import { loadEditableContent } from '$lib/helpers/content-access'
import { loadExistingFiles } from '../stores/location-store'
import type { PageLoad } from './$types'

export const load: PageLoad = async ({ params, parent }) => {
  await parent()
  const { content, files } = await loadEditableContent(params.id, loadExistingFiles)

  return {
    ...content,
    existingFiles: files.files,
    allExistingFiles: files.allFiles,
    existingPreviewUrl: files.previewUrl,
    existingPreviewFileIds: files.previewFileIds,
  }
}
