import type { TEmail } from '../common/messaging/messaging.service.js'

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)

export function buildPublisherInviteEmail(params: { to: string; inviterTitle: string; acceptUrl: string }): TEmail {
  const subject = `${params.inviterTitle} wants to publish on your behalf on Chapter IP`
  const text = [
    `${params.inviterTitle} asked for permission to publish content on Chapter IP on your behalf.`,
    'Content they publish will be owned by your account.',
    `To allow it, sign in with ${params.to} and accept the invite: ${params.acceptUrl}`,
    'If you did not expect this, ignore this email.',
  ].join('\n\n')
  const title = escapeHtml(params.inviterTitle)
  const html = `<p><b>${title}</b> asked for permission to publish content on Chapter IP on your behalf.</p>
<p>Content they publish will be owned by your account.</p>
<p><a href="${escapeHtml(params.acceptUrl)}">Review and accept the invite</a></p>
<p>Sign in with ${escapeHtml(params.to)} to accept it. If you did not expect this, ignore this email.</p>`
  return { to: params.to, subject, text, html }
}
