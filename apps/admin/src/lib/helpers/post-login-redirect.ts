const STORAGE_KEY = 'post_login_path'
const ALLOWED_PREFIX = '/authed/'

export function rememberPostLoginPath(path: string) {
  if (path.startsWith(ALLOWED_PREFIX)) localStorage.setItem(STORAGE_KEY, path)
}

export function takePostLoginPath(fallback: string): string {
  const path = localStorage.getItem(STORAGE_KEY)
  localStorage.removeItem(STORAGE_KEY)
  return path?.startsWith(ALLOWED_PREFIX) ? path : fallback
}
