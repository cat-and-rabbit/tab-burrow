import type {
  ArchiveGroup,
  ArchiveGroupSearchDocument,
  ArchiveItemSearchEntry
} from '../types';

export interface ArchiveSearchDocumentMatch {
  groupId: string;
  matchingItemIds: string[];
}

export function normalizeArchiveSearchQuery(query: string): string[] {
  return normalizeSearchText(query).split(' ').filter(Boolean);
}

export function createArchiveGroupSearchDocument(
  archiveGroup: ArchiveGroup,
  updatedAt = Date.now()
): ArchiveGroupSearchDocument {
  return {
    schemaVersion: 1,
    groupId: archiveGroup.id,
    updatedAt,
    groupTokens: createSearchTokens([archiveGroup.title]),
    items: archiveGroup.items.map((item): ArchiveItemSearchEntry => {
      return {
        itemId: item.id,
        tokens: createSearchTokens([
          item.title,
          item.url,
          getUrlHostname(item.url)
        ])
      };
    })
  };
}

export function findArchiveSearchMatches(
  query: string,
  searchDocuments: readonly ArchiveGroupSearchDocument[]
): ArchiveSearchDocumentMatch[] {
  const queryTokens = normalizeArchiveSearchQuery(query);

  if (queryTokens.length === 0) {
    return [];
  }

  return searchDocuments
    .map((searchDocument) =>
      findArchiveSearchMatch(queryTokens, searchDocument)
    )
    .filter((match): match is ArchiveSearchDocumentMatch => match !== undefined);
}

function findArchiveSearchMatch(
  queryTokens: readonly string[],
  searchDocument: ArchiveGroupSearchDocument
): ArchiveSearchDocumentMatch | undefined {
  if (doesTokenSetMatchQuery(queryTokens, searchDocument.groupTokens)) {
    return {
      groupId: searchDocument.groupId,
      matchingItemIds: searchDocument.items.map((item) => item.itemId)
    };
  }

  const matchingItemIds = searchDocument.items
    .filter((item) => doesTokenSetMatchQuery(queryTokens, item.tokens))
    .map((item) => item.itemId);

  if (matchingItemIds.length === 0) {
    return undefined;
  }

  return {
    groupId: searchDocument.groupId,
    matchingItemIds
  };
}

function doesTokenSetMatchQuery(
  queryTokens: readonly string[],
  searchableTokens: readonly string[]
): boolean {
  return queryTokens.every((queryToken) =>
    searchableTokens.some((searchableToken) =>
      searchableToken.includes(queryToken)
    )
  );
}

function createSearchTokens(values: ReadonlyArray<string | undefined>): string[] {
  return [...new Set(values.map(normalizeSearchText).filter(Boolean))];
}

function normalizeSearchText(value: string | undefined): string {
  return value?.trim().toLowerCase().replace(/\s+/g, ' ') ?? '';
}

function getUrlHostname(url: string): string | undefined {
  try {
    return new URL(url).hostname;
  } catch {
    return undefined;
  }
}
