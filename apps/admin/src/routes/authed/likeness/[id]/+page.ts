import { loadEditableContent } from '$lib/helpers/content-access'
import { loadExistingFiles } from '../stores/likeness-store'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, parent }) => {
  await parent()
  const { content, files: existingFiles } = await loadEditableContent(params.id, loadExistingFiles)

  return { ...content, existingFiles }
}
