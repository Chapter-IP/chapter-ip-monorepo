import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  forwardTransaction: vi.fn(),
  initProvider: vi.fn(),
  getSigner: vi.fn(),
  getContract: vi.fn(),
}))

vi.mock('@repo/fe-services', () => ({
  forwardTransaction: mocks.forwardTransaction,
}))

vi.mock('@repo/fe-evm-provider', () => ({
  initProvider: mocks.initProvider,
  getSigner: mocks.getSigner,
  ethers: { getAddress: (address: string) => address },
}))

vi.mock('$lib', () => ({
  authStore: {
    state: {
      accessToken: 'access-token',
    },
  },
}))

vi.mock('$lib/stores/config.svelte', () => ({
  configStore: {
    getContract: mocks.getContract,
  },
  ContractName: {},
}))

import BlockchainService from './blockchain.service'

const createProvider = () => ({
  waitForTransaction: vi.fn().mockResolvedValue({ status: 1 }),
})

const createContentContract = () => ({
  ownerOf: vi.fn(),
  transferFrom: {
    populateTransaction: vi.fn().mockResolvedValue({ data: '0xtransfer' }),
  },
  getLicensePriceFiat: vi.fn(),
  getLicensePriceToken: vi.fn(),
  setLicensePriceFiat: {
    populateTransaction: vi.fn().mockResolvedValue({ data: '0x' }),
  },
  setLicensePriceToken: {
    populateTransaction: vi.fn().mockResolvedValue({ data: '0x' }),
  },
})

const mockOnChainPrices = (prices: Record<number, { fiat: number; token: number }>) => {
  const contract = mocks.getContract()
  contract.getLicensePriceFiat.mockImplementation((_tokenId: string, licenseType: number) =>
    Promise.resolve(prices[licenseType].fiat),
  )
  contract.getLicensePriceToken.mockImplementation((_tokenId: string, licenseType: number) =>
    Promise.resolve(prices[licenseType].token),
  )
}

describe('BlockchainService.updateContentPrices', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
    mocks.initProvider.mockResolvedValue({})
    mocks.getContract.mockReturnValue(createContentContract())
    mocks.getSigner.mockResolvedValue({ provider: createProvider() })
    mocks.forwardTransaction.mockResolvedValue('0x-hash')
  })

  it('forwards price transactions sequentially and awaits each receipt', async () => {
    const service = new BlockchainService('access-token')

    await service.updateContentPrices('token-id', { oneTimePrice: 5, lifetimePrice: 10 })

    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).toHaveBeenCalledTimes(2)
    expect(mocks.getContract().setLicensePriceToken.populateTransaction).toHaveBeenCalledTimes(2)
    expect(mocks.forwardTransaction).toHaveBeenCalledTimes(4)
  })

  it('skips when there are no transactions to forward', async () => {
    const service = new BlockchainService('access-token')

    await service.updateContentPrices('token-id', { oneTimePrice: 0 })

    expect(mocks.forwardTransaction).not.toHaveBeenCalled()
    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).not.toHaveBeenCalled()
    expect(mocks.getContract().getLicensePriceFiat).not.toHaveBeenCalled()
  })

  it('skips forwarding when the on-chain prices already match', async () => {
    mockOnChainPrices({
      [2]: { fiat: 500, token: 5_000_000 },
      [0]: { fiat: 1000, token: 10_000_000 },
    })
    const service = new BlockchainService('access-token')

    await service.updateContentPrices('token-id', { oneTimePrice: 5, lifetimePrice: 10 })

    expect(mocks.forwardTransaction).not.toHaveBeenCalled()
    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).not.toHaveBeenCalled()
    expect(mocks.getContract().setLicensePriceToken.populateTransaction).not.toHaveBeenCalled()
  })

  it('updates only the license types whose price changed', async () => {
    mockOnChainPrices({
      [2]: { fiat: 500, token: 5_000_000 },
      [0]: { fiat: 0, token: 0 },
    })
    const service = new BlockchainService('access-token')

    await service.updateContentPrices('token-id', { oneTimePrice: 5, lifetimePrice: 10 })

    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).toHaveBeenCalledTimes(1)
    expect(mocks.getContract().setLicensePriceToken.populateTransaction).toHaveBeenCalledTimes(1)
    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).toHaveBeenCalledWith('token-id', 0, 1000)
    expect(mocks.getContract().setLicensePriceToken.populateTransaction).toHaveBeenCalledWith('token-id', 0, 10_000_000)
    expect(mocks.forwardTransaction).toHaveBeenCalledTimes(2)
  })

  it('writes the price when reading the on-chain price fails', async () => {
    const contract = mocks.getContract()
    contract.getLicensePriceFiat.mockRejectedValue(new Error('read failed'))
    contract.getLicensePriceToken.mockRejectedValue(new Error('read failed'))
    const service = new BlockchainService('access-token')

    await service.updateContentPrices('token-id', { oneTimePrice: 5 })

    expect(mocks.getContract().setLicensePriceFiat.populateTransaction).toHaveBeenCalledWith('token-id', 2, 500)
    expect(mocks.getContract().setLicensePriceToken.populateTransaction).toHaveBeenCalledWith('token-id', 2, 5_000_000)
    expect(mocks.forwardTransaction).toHaveBeenCalledTimes(2)
  })

  it('throws when a receipt status is zero', async () => {
    mockOnChainPrices({ [2]: { fiat: 0, token: 0 } })
    const provider = { waitForTransaction: vi.fn().mockResolvedValue({ status: 0 }) }
    mocks.getSigner.mockResolvedValue({ provider })

    const service = new BlockchainService('access-token')

    const act = () => service.updateContentPrices('token-id', { oneTimePrice: 5 })

    await expect(act()).rejects.toThrow('Transaction failed')
  })

  it('throws when the provider is missing', async () => {
    mockOnChainPrices({ [2]: { fiat: 0, token: 0 } })
    mocks.getSigner.mockResolvedValue({})

    const service = new BlockchainService('access-token')

    const act = () => service.updateContentPrices('token-id', { oneTimePrice: 5 })

    await expect(act()).rejects.toThrow('Provider is not initialized')
  })

  it('rejects when forwarding a transaction times out', async () => {
    vi.useFakeTimers()
    mockOnChainPrices({ [2]: { fiat: 0, token: 0 } })
    mocks.forwardTransaction.mockReturnValue(new Promise(() => {}))
    const service = new BlockchainService('access-token')

    const result = service.updateContentPrices('token-id', { oneTimePrice: 5 }).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(90_000)

    await expect(result).resolves.toEqual(new Error('Forward transaction timed out'))
  })
})

describe('BlockchainService token ownership', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.initProvider.mockResolvedValue({})
    mocks.getContract.mockReturnValue(createContentContract())
    mocks.forwardTransaction.mockResolvedValue('0x-hash')
  })

  it('transfers the token from the current user to the recipient and waits for the receipt', async () => {
    const provider = createProvider()
    mocks.getSigner.mockResolvedValue({ provider, getAddress: vi.fn().mockResolvedValue('0xMe') })
    const service = new BlockchainService('access-token')

    await service.transferToken('token-id', '0xOwner')

    expect(mocks.getContract().transferFrom.populateTransaction).toHaveBeenCalledWith('0xMe', '0xOwner', 'token-id')
    expect(mocks.forwardTransaction).toHaveBeenCalledWith({ data: '0xtransfer' }, expect.any(Object))
    expect(provider.waitForTransaction).toHaveBeenCalledWith('0x-hash', 1, 90_000)
  })

  it('rejects when the transfer receipt status is zero', async () => {
    const provider = { waitForTransaction: vi.fn().mockResolvedValue({ status: 0 }) }
    mocks.getSigner.mockResolvedValue({ provider, getAddress: vi.fn().mockResolvedValue('0xMe') })
    const service = new BlockchainService('access-token')

    const act = () => service.transferToken('token-id', '0xOwner')

    await expect(act()).rejects.toThrow('Transaction failed')
  })

  it('reads the token owner from the content contract', async () => {
    mocks.getSigner.mockResolvedValue({ provider: createProvider() })
    mocks.getContract().ownerOf.mockResolvedValue('0xOwner')
    const service = new BlockchainService('access-token')

    const owner = await service.getTokenOwner('token-id')

    expect(owner).toBe('0xOwner')
    expect(mocks.getContract().ownerOf).toHaveBeenCalledWith('token-id')
  })
})
