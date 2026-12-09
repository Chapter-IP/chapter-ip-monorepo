import { Contract, getAddress, ZeroAddress } from 'ethers'
import type { CommonEvmService } from '../common/evm/evm.service.js'
import type { TPublisherCreateContent } from './content-registration.dto.js'

function licensePrice(cents = 0) {
  const fiat = BigInt(cents)
  // CRED uses six decimals, so one cent corresponds to 10,000 token base units.
  return { fiat, token: fiat * 10_000n }
}

export async function mintPublisherToken(
  evm: CommonEvmService,
  contract: Contract,
  publisherSub: string,
  prices?: TPublisherCreateContent['prices'],
): Promise<string> {
  const recipient = getAddress(await evm.getUserEvmAddressBySub(publisherSub))
  const { chainId } = await evm.getProvider().getNetwork()
  const lifetime = licensePrice(prices?.lifetimePrice)
  const oneTime = licensePrice(prices?.oneTimePrice)
  const tx = await contract.mintWithPrices.populateTransaction(
    recipient,
    '',
    '',
    lifetime.fiat,
    lifetime.token,
    0,
    0,
    0,
    0,
    oneTime.fiat,
    oneTime.token,
    0,
    { chainId },
  )

  const receipt = await evm.forwardClientTransaction(tx, recipient)
  const contractAddress = (await contract.getAddress()).toLowerCase()
  const mintTopics = contract.interface.encodeFilterTopics('Transfer', [ZeroAddress, recipient])
  const mint = receipt.logs.find(
    (log) => log.address.toLowerCase() === contractAddress && mintTopics.every((topic, i) => log.topics[i] === topic),
  )
  if (!mint) throw new Error('Mint receipt is missing the content token transfer to the publisher')
  const { tokenId } = contract.interface.decodeEventLog('Transfer', mint.data, mint.topics)
  return tokenId.toString()
}
