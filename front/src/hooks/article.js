import { merge } from 'allof-merge'

import { toYaml } from '../components/organisms/metadata/yaml.js'
import { executeQuery } from '../helpers/graphQL.js'
import { clean } from '../schemas/schemas.js'
import {
  addArticleTags,
  deleteArticle,
  duplicateArticle,
  getArticleMetadata,
  getArticlePreviewStylesheet,
  getArticleTags,
  getEditableArticle,
  removeArticleTags,
  setArticleNakalaLink,
  setArticleZoteroLink,
  updateArticle,
  updateArticleBibliography,
  updateArticleWorkingVersion,
} from './Article.graphql'
import { createArticle, getWorkspaceArticles } from './Articles.graphql'
import useFetchData, {
  useConditionalFetchData,
  useMutateData,
} from './graphql.js'
import { useActiveUserId } from './user.js'
import {
  createArticleVersion,
  getArticleVersion,
  getArticleVersions,
  renameVersion,
} from './Versions.graphql'
import { getArticleWorkspaces } from './Workspaces.graphql'

export function useArticleTagActions({ articleId }) {
  const { data, mutate, error, isLoading } = useFetchData(
    { query: getArticleTags, variables: { articleId } },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  )
  const add = async (tagId) => {
    const result = await executeQuery({
      query: addArticleTags,
      variables: {
        articleId,
        tags: [tagId],
      },
    })
    const tags = result.addArticleTags
    mutate(
      {
        article: {
          tags,
        },
      },
      { revalidate: false }
    )
    return tags
  }
  const remove = async (tagId) => {
    const result = await executeQuery({
      query: removeArticleTags,
      variables: {
        articleId,
        tags: [tagId],
      },
    })
    const tags = result.removeArticleTags
    mutate(
      {
        article: {
          tags,
        },
      },
      { revalidate: false }
    )
    return tags
  }

  return {
    tags: data?.article?.tags || [],
    isLoading,
    error,
    add,
    remove,
  }
}

export function useArticlesActions({ activeWorkspaceId }) {
  const { mutate: mutateArticles } = useMutateData({
    query: getWorkspaceArticles,
    variables: {
      workspaceId: activeWorkspaceId,
      isPersonalWorkspace: !activeWorkspaceId,
      filter: {
        workspaceId: activeWorkspaceId,
      },
    },
  })
  const create = async (createInput) => {
    const { createArticle: createdArticle } = await executeQuery({
      query: createArticle,
      variables: { input: createInput },
    })
    await mutateArticles(async (data) => {
      if (!data) {
        return data
      }
      return {
        ...data,
        articles: [createdArticle, ...data.articles],
        workspace: {
          ...data.workspace,
          articles: [createdArticle, ...data.articles],
        },
      }
    })
  }
  return {
    create,
  }
}

export function useArticleActions({ articleId, activeWorkspaceId }) {
  const activeUserId = useActiveUserId()
  const { mutate: mutateArticleWorkspaces } = useMutateData({
    query: getArticleWorkspaces,
    variables: { articleId },
  })
  const { mutate: mutateArticles } = useMutateData({
    query: getWorkspaceArticles,
    variables: {
      workspaceId: activeWorkspaceId,
      isPersonalWorkspace: !activeWorkspaceId,
      filter: {
        workspaceId: activeWorkspaceId,
      },
    },
  })
  const copy = async (toUserId) => {
    return await executeQuery({
      query: duplicateArticle,
      variables: {
        userId: toUserId,
        articleId,
      },
    })
  }
  const duplicate = async (article) => {
    const result = await executeQuery({
      query: duplicateArticle,
      variables: {
        userId: activeUserId,
        articleId,
      },
    })
    const duplicatedArticle = {
      ...article,
      ...result.duplicateArticle,
      contributors: [],
      versions: [],
    }
    await mutateArticles(async (data) => {
      return {
        ...data,
        articles: [duplicatedArticle, ...(data?.articles ?? [])],
        workspace: {
          ...(data?.workspace ?? {}),
          articles: [duplicatedArticle, ...(data?.articles ?? [])],
        },
      }
    })
  }
  const remove = async () => {
    await executeQuery({
      query: deleteArticle,
      variables: { articleId },
    })
    await mutateArticles(async (data) => {
      if (!data) {
        return data
      }
      const updatedArticles =
        data.articles?.filter((article) => article.id !== articleId) ?? []
      return {
        ...data,
        articles: updatedArticles,
        workspace: {
          ...data.workspace,
          articles: updatedArticles,
        },
      }
    })
  }
  const update = async (article, { title, tags, workspaces }) => {
    const response = await executeQuery({
      query: updateArticle,
      variables: {
        articleId,
        input: {
          title,
          tags,
          workspaces,
        },
      },
    })
    const updatedArticle = {
      ...article,
      ...response.updateArticle,
    }
    await mutateArticleWorkspaces()
    await mutateArticles(async (data) => {
      if (!data) {
        return data
      }
      const updatedArticles = data.articles.map((article) =>
        article.id === updatedArticle.id ? updatedArticle : article
      )
      return {
        ...data,
        articles: updatedArticles,
        workspace: {
          ...data.workspace,
          articles: updatedArticles,
        },
      }
    })
  }

  return {
    copy,
    duplicate,
    remove,
    update,
  }
}

const emptyYaml = `---
---`

export function useArticleMetadata({ articleId, versionId }) {
  const hasVersion = typeof versionId === 'string'
  const { data, error, mutate, isLoading } = useFetchData(
    {
      query: getArticleMetadata,
      variables: { articleId, versionId: versionId ?? '', hasVersion },
    },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  )
  const { mutate: mutateEditableArticle } = useMutateData({
    query: getEditableArticle,
    variables: {
      article: articleId,
      hasVersion,
      version: versionId ?? '',
    },
  })

  const updateMetadataFormType = async (metadataFormType) => {
    if (versionId) {
      return
    }

    await executeQuery({
      query: updateArticleWorkingVersion,
      variables: {
        articleId: articleId,
        input: { metadataFormType },
      },
    })
    // TODO use a common query for all mutations
    await mutate(
      async (data) => {
        if (!data?.article) {
          return data
        }
        return {
          article: {
            ...data.article,
            workingVersion: {
              ...data.article.workingVersion,
              metadataFormType: metadataFormType,
            },
          },
        }
      },
      { revalidate: false }
    )
  }

  const updateMetadata = async (metadata) => {
    if (versionId) {
      return
    }
    await executeQuery({
      query: updateArticleWorkingVersion,
      variables: {
        articleId: articleId,
        input: { metadata },
      },
    })
    await mutate(
      async (data) => {
        if (!data?.article) {
          return data
        }
        return {
          article: {
            ...data.article,
            workingVersion: {
              ...data.article.workingVersion,
              metadata: metadata,
            },
          },
        }
      },
      { revalidate: false }
    )
    await mutateEditableArticle()
  }

  const metadata = hasVersion
    ? data?.version?.metadata
    : data?.article?.workingVersion?.metadata

  const options = data?.article?.workspaces
    ?.filter((w) => w.formMetadata.data !== null)
    .map((w) => {
      try {
        const data = merge(JSON.parse(w.formMetadata.data))
        const ui =
          w.formMetadata.ui !== null ? JSON.parse(w.formMetadata.ui) : {}
        return {
          name: data.title || 'untitled',
          data,
          ui,
        }
      } catch (e) {
        console.error(
          `Ignore form metadata configured on workspace id: ${w.id}`,
          e
        )
        return null
      }
    })
    ?.filter((o) => o !== null)

  const metadataFormType = hasVersion
    ? data?.version?.metadataFormType
    : data?.article?.workingVersion?.metadataFormType

  const metadataYaml = metadata ? toYaml(clean(metadata)) : emptyYaml
  return {
    metadata,
    metadataFormType,
    metadataFormTypeOptions: options ?? [],
    metadataYaml: metadataYaml === '' ? emptyYaml : metadataYaml,
    updateMetadata,
    updateMetadataFormType,
    isLoading,
    error,
  }
}

export function useEditableArticle({ articleId, versionId }) {
  const hasVersion = typeof versionId === 'string'
  const { data, mutate, error, isLoading } = useFetchData(
    {
      query: getEditableArticle,
      variables: {
        article: articleId,
        hasVersion,
        version: versionId ?? '',
      },
    },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      fallbackData: {
        article: {},
      },
    }
  )

  const updateBibliography = async (bibtex) => {
    if (hasVersion) {
      // can only update the bibliography on the working copy
      return
    }
    const result = await executeQuery({
      query: updateArticleBibliography,
      variables: {
        articleId,
        input: {
          bib: bibtex,
        },
      },
    })
    const bibliography = result.updateArticleBibliography
    await mutate(
      async (data) => {
        if (!data?.article) {
          return data
        }
        return {
          article: {
            ...data.article,
            workingVersion: {
              ...data.article.workingVersion,
              bib: bibtex,
              bibliography,
            },
          },
        }
      },
      { revalidate: false }
    )
  }

  const updateZoteroLink = async (url) => {
    const response = await executeQuery({
      query: setArticleZoteroLink,
      variables: {
        articleId: articleId,
        url,
      },
    })
    await mutate(
      async (data) => {
        if (!data?.article) {
          return data
        }
        return {
          article: {
            ...data.article,
            ...response.setArticleZoteroLink,
          },
        }
      },
      { revalidate: false }
    )
  }

  const updateNakalaLink = async (url) => {
    const response = await executeQuery({
      query: setArticleNakalaLink,
      variables: {
        articleId: articleId,
        url,
      },
    })
    await mutate(
      async (data) => {
        if (!data?.article) {
          return data
        }
        return {
          article: {
            ...data.article,
            ...response.setArticleNakalaLink,
          },
        }
      },
      { revalidate: false }
    )
  }

  const bibtex = hasVersion
    ? (data?.article?.version?.bib ?? '')
    : (data?.article?.workingVersion?.bib ?? '')

  const entries = hasVersion
    ? (data?.article?.version?.bibliography ?? [])
    : (data?.article?.workingVersion?.bibliography ?? [])

  return {
    article: data?.article,
    updateBibliography,
    updateZoteroLink,
    updateNakalaLink,
    bibliography: {
      bibtex,
      entries,
    },
    isLoading,
    error,
  }
}

export function useArticleVersions({ articleId }) {
  const { data, error, isLoading } = useFetchData(
    { query: getArticleVersions, variables: { article: articleId } },
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  )

  return {
    error,
    isLoading,
    article: data?.article,
  }
}

/**
 * Stylesheet of the paginated preview, the default one when the article has none.
 *
 * @param {object} params
 * @param {string} params.articleId
 * @param {boolean} params.enabled fetched only when enabled
 * @returns {{ stylesheet: string|undefined, error: Error|undefined, isLoading: boolean }}
 */
export function useArticlePreviewStylesheet({ articleId, enabled }) {
  const { data, error, isLoading } = useConditionalFetchData(
    enabled
      ? { query: getArticlePreviewStylesheet, variables: { articleId } }
      : null,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
    }
  )

  return {
    error,
    isLoading,
    stylesheet: data?.article.settings.preview.stylesheet,
  }
}

export function useArticleVersion({ versionId }) {
  const { data, error, isLoading } = useConditionalFetchData(
    versionId ? { query: getArticleVersion, variables: { versionId } } : null,
    {
      revalidateOnFocus: false,
      revalidateOnReconnect: false,
      fallbackData: {
        version: {},
      },
    }
  )

  return {
    error,
    isLoading,
    version: data?.version,
  }
}

export function useArticleVersionActions({ articleId }) {
  const { mutate } = useMutateData({
    query: getArticleVersions,
    variables: { article: articleId },
  })
  const create = async (version) => {
    const response = await executeQuery({
      query: createArticleVersion,
      variables: {
        articleId,
        major: version.major,
        message: version.description,
      },
    })
    await mutate(async (data) => ({
      article: {
        ...data?.article,
        versions: response.createArticleVersion.versions,
      },
    }))
  }
  const updateDescription = async ({ versionId, description }) => {
    const response = await executeQuery({
      query: renameVersion,
      variables: {
        versionId,
        name: description,
      },
    })
    await mutate(async (data) => ({
      article: {
        ...data?.article,
        versions: data.article.versions.map((v) => {
          if (v.id === versionId) {
            return {
              ...v,
              ...response.renameVersion,
            }
          }
          return v
        }),
      },
    }))
  }

  return {
    create,
    updateDescription,
  }
}
