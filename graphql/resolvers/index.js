const {
  User,
  Query: UserQuery,
  Mutation: UserMutation,
} = require('./userResolver')
const {
  Article,
  ArticlePreviewSettings,
  WorkingVersion,
  Query: ArticleQuery,
  Mutation: ArticleMutation,
} = require('./articleResolver')
const { Tag, Query: TagQuery, Mutation: TagMutation } = require('./tagResolver')
const {
  Version,
  Query: VersionQuery,
  Mutation: VersionMutation,
} = require('./versionResolver')
const {
  Workspace,
  Query: WorkspaceQuery,
  Mutation: WorkspaceMutation,
} = require('./workspaceResolver')
const {
  Corpus,
  Query: CorpusQuery,
  Mutation: CorpusMutation,
} = require('./corpusResolver')
const { Mutation: AuthMutation } = require('./authResolver')
const { Query: StatsQuery } = require('./statsResolver')
const { Query: SearchQuery } = require('./searchResolver')
const {
  EmailAddressResolver,
  JWTResolver,
  HexColorCodeResolver,
  DateTimeResolver,
} = require('graphql-scalars')
const { GraphQLJSON, GraphQLJSONObject } = require('./jsonScalar.js')

/**
 * Expose the identifier as `id` (instead of the MongoDB `_id`),
 * for both Mongoose documents and lean objects.
 */
function withId(resolvers = {}) {
  return {
    ...resolvers,
    id: (object) => object._id.toString(),
  }
}

module.exports = {
  // Custom Scalars
  JSON: GraphQLJSON,
  JSONObject: GraphQLJSONObject,
  EmailAddress: EmailAddressResolver,
  JWT: JWTResolver,
  HexColorCode: HexColorCodeResolver,
  DateTime: DateTimeResolver,

  // Types and Nested queries/mutations
  User: withId(User),
  UserSearch: withId(),
  Article: withId(Article),
  Tag: withId(Tag),
  Version: withId(Version),
  ArticlePreviewSettings,
  WorkingVersion,
  Workspace: withId(Workspace),
  Corpus: withId(Corpus),
  // Root queries & mutations
  Query: {
    ...UserQuery,
    ...ArticleQuery,
    ...TagQuery,
    ...VersionQuery,
    ...StatsQuery,
    ...WorkspaceQuery,
    ...CorpusQuery,
    ...SearchQuery,
  },
  Mutation: {
    ...UserMutation,
    ...ArticleMutation,
    ...TagMutation,
    ...VersionMutation,
    ...AuthMutation,
    ...WorkspaceMutation,
    ...CorpusMutation,
  },
}
