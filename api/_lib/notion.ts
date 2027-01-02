import {
  Client,
  isFullBlock,
  isFullDatabase,
  isFullPage,
} from '@notionhq/client';
import type {
  BlockObjectRequest,
  PageObjectResponse,
} from '@notionhq/client/build/src/api-endpoints.js';
import type { ExtractedEvent } from './ai-events.js';

export const NOTION_PROPS = {
  title: 'Nom',                     // Title property
  eventDate: "Date de l'événement", // Date property
  sendDate: "Date d'envoi (J-7)",   // Formula or Date property (J-7)
  status: 'Statut Newsletter',      // Select: "À préparer" | "Brouillon prêt" | "Validé / Programmé" | "Envoyé"
  ccCampaignId: 'ID Brouillon CC',  // Rich text property
  gmailMessageId: 'Gmail ID',       // Rich text property (extra dedup guard)
  eventUrl: 'URL Événement',        // Optional URL property (fallback: Resy)
  imageUrl: 'Image URL',            // Optional URL property (fallback: none)
} as const;

export const NOTION_STATUS = {
  TO_PREPARE: 'À préparer',
  DRAFT_READY: 'Brouillon prêt',
  SCHEDULED: 'Validé / Programmé',
  SENT: 'Envoyé',
} as const;

const NOTION_MAX_TEXT_CHUNK = 1900;
const NOTION_MAX_CHILDREN_PER_CALL = 95;

export interface NotionDueEvent {
  pageId: string;
  pageUrl: string;
  title: string;
  eventDate: string;
  sendDate: string | null;
  eventUrl: string | null;
  imageUrl: string | null;
  pageContent: string;
}

const dataSourceIdCache = new Map<string, string>();

function getNotionConfig(): { client: Client; rawDbId: string } {
  const apiKey = process.env.NOTION_API_KEY?.trim();
  const rawDbId = process.env.NOTION_EVENTS_DB_ID?.trim();

  if (!apiKey || !rawDbId) {
    throw new Error(
      'Configuration Notion incomplète : définissez NOTION_API_KEY et NOTION_EVENTS_DB_ID.'
    );
  }

  return {
    client: new Client({ auth: apiKey }),
    rawDbId,
  };
}

async function resolveDataSourceId(client: Client, rawDbId: string): Promise<string> {
  const cached = dataSourceIdCache.get(rawDbId);
  if (cached) return cached;

  try {
    const db = await client.databases.retrieve({ database_id: rawDbId });
    if (isFullDatabase(db) && db.data_sources.length > 0 && db.data_sources[0]?.id) {
      const dsId = db.data_sources[0].id;
      dataSourceIdCache.set(rawDbId, dsId);
      return dsId;
    }
  } catch {
    // NOTION_EVENTS_DB_ID may already be a Notion data_source_id
  }

  dataSourceIdCache.set(rawDbId, rawDbId);
  return rawDbId;
}

function splitTextIntoChunks(text: string, maxLen: number = NOTION_MAX_TEXT_CHUNK): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < normalized.length) {
    let end = Math.min(cursor + maxLen, normalized.length);
    if (end < normalized.length) {
      const lastNewline = normalized.lastIndexOf('\n', end);
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastNewline > cursor + Math.floor(maxLen * 0.5)) {
        end = lastNewline;
      } else if (lastSpace > cursor + Math.floor(maxLen * 0.5)) {
        end = lastSpace;
      }
    }
    const slice = normalized.slice(cursor, end).trim();
    if (slice) chunks.push(slice);
    cursor = end;
    while (cursor < normalized.length && (normalized[cursor] === '\n' || normalized[cursor] === ' ')) {
      cursor += 1;
    }
  }

  return chunks;
}

function makeParagraphBlock(content: string): BlockObjectRequest {
  return {
    object: 'block',
    type: 'paragraph',
    paragraph: {
      rich_text: [
        {
          type: 'text',
          text: { content: content.slice(0, NOTION_MAX_TEXT_CHUNK) },
        },
      ],
    },
  };
}

function makeHeading2Block(content: string): BlockObjectRequest {
  return {
    object: 'block',
    type: 'heading_2',
    heading_2: {
      rich_text: [
        {
          type: 'text',
          text: { content: content.slice(0, NOTION_MAX_TEXT_CHUNK) },
        },
      ],
    },
  };
}

function makeBulletBlock(content: string): BlockObjectRequest {
  return {
    object: 'block',
    type: 'bulleted_list_item',
    bulleted_list_item: {
      rich_text: [
        {
          type: 'text',
          text: { content: content.slice(0, NOTION_MAX_TEXT_CHUNK) },
        },
      ],
    },
  };
}

function extractRichTextPlain(items: Array<{ plain_text: string }> | undefined): string {
  if (!Array.isArray(items)) return '';
  return items.map((item) => item.plain_text).join('').trim();
}

function readTitleProperty(page: PageObjectResponse, propName: string): string {
  const prop = page.properties[propName];
  if (prop?.type === 'title') {
    return extractRichTextPlain(prop.title);
  }
  // Fallback: locate the database's title property if renamed
  for (const candidate of Object.values(page.properties)) {
    if (candidate.type === 'title') {
      return extractRichTextPlain(candidate.title);
    }
  }
  return '';
}

function readDateOrFormulaDate(page: PageObjectResponse, propName: string): string | null {
  const prop = page.properties[propName];
  if (!prop) return null;
  if (prop.type === 'date') {
    return prop.date?.start ?? null;
  }
  if (prop.type === 'formula' && prop.formula.type === 'date') {
    return prop.formula.date?.start ?? null;
  }
  return null;
}

function readOptionalUrlProperty(page: PageObjectResponse, propName: string): string | null {
  const prop = page.properties[propName];
  if (!prop) return null;
  if (prop.type === 'url' && prop.url) {
    return prop.url.trim() || null;
  }
  if (prop.type === 'rich_text') {
    const text = extractRichTextPlain(prop.rich_text);
    return /^https?:\/\//i.test(text) ? text : null;
  }
  return null;
}

async function readPageBlocksText(client: Client, pageId: string): Promise<string> {
  const lines: string[] = [];
  let cursor: string | undefined;

  do {
    const res = await client.blocks.children.list({
      block_id: pageId,
      page_size: 100,
      start_cursor: cursor,
    });

    for (const block of res.results) {
      if (!isFullBlock(block)) continue;
      switch (block.type) {
        case 'heading_1': {
          const text = extractRichTextPlain(block.heading_1.rich_text);
          if (text) lines.push(`# ${text}`);
          break;
        }
        case 'heading_2': {
          const text = extractRichTextPlain(block.heading_2.rich_text);
          if (text) lines.push(`## ${text}`);
          break;
        }
        case 'heading_3': {
          const text = extractRichTextPlain(block.heading_3.rich_text);
          if (text) lines.push(`### ${text}`);
          break;
        }
        case 'paragraph': {
          const text = extractRichTextPlain(block.paragraph.rich_text);
          if (text) lines.push(text);
          break;
        }
        case 'bulleted_list_item': {
          const text = extractRichTextPlain(block.bulleted_list_item.rich_text);
          if (text) lines.push(`- ${text}`);
          break;
        }
        case 'numbered_list_item': {
          const text = extractRichTextPlain(block.numbered_list_item.rich_text);
          if (text) lines.push(`- ${text}`);
          break;
        }
        case 'quote': {
          const text = extractRichTextPlain(block.quote.rich_text);
          if (text) lines.push(`> ${text}`);
          break;
        }
        case 'callout': {
          const text = extractRichTextPlain(block.callout.rich_text);
          if (text) lines.push(text);
          break;
        }
        case 'to_do': {
          const text = extractRichTextPlain(block.to_do.rich_text);
          if (text) lines.push(`- [${block.to_do.checked ? 'x' : ' '}] ${text}`);
          break;
        }
        case 'toggle': {
          const text = extractRichTextPlain(block.toggle.rich_text);
          if (text) lines.push(text);
          break;
        }
        default:
          break;
      }
    }

    cursor = res.has_more && res.next_cursor ? res.next_cursor : undefined;
  } while (cursor);

  return lines.join('\n').trim();
}

export async function eventExistsByGmailId(gmailMessageId: string): Promise<boolean> {
  const { client, rawDbId } = getNotionConfig();
  const dataSourceId = await resolveDataSourceId(client, rawDbId);

  const response = await client.dataSources.query({
    data_source_id: dataSourceId,
    page_size: 1,
    filter: {
      property: NOTION_PROPS.gmailMessageId,
      rich_text: {
        equals: gmailMessageId,
      },
    },
  });

  return response.results.length > 0;
}

export async function createEventPage(
  event: ExtractedEvent,
  rawEmail: {
    id: string;
    from: string;
    subject: string;
    body: string;
    attachmentNames?: string[];
  }
): Promise<{ pageId: string; url: string | null }> {
  const { client, rawDbId } = getNotionConfig();
  const dataSourceId = await resolveDataSourceId(client, rawDbId);

  const baseTitle = event.title.trim() || rawEmail.subject.trim() || 'Événement Bleu Provence';
  const needsClarificationPrefix =
    (!event.event_date || event.needs_clarification) &&
    !/^\[À clarifier\]/i.test(baseTitle);
  const finalTitle = needsClarificationPrefix ? `[À clarifier] ${baseTitle}` : baseTitle;

  const properties: NonNullable<Parameters<Client['pages']['create']>[0]['properties']> = {
    [NOTION_PROPS.title]: {
      title: [{ text: { content: finalTitle.slice(0, 200) } }],
    },
    [NOTION_PROPS.status]: {
      select: { name: NOTION_STATUS.TO_PREPARE },
    },
    [NOTION_PROPS.gmailMessageId]: {
      rich_text: [{ text: { content: rawEmail.id } }],
    },
  };

  if (event.event_date) {
    properties[NOTION_PROPS.eventDate] = {
      date: { start: event.event_date },
    };
  }

  const children: BlockObjectRequest[] = [
    makeHeading2Block('Résumé & Détails'),
    makeBulletBlock(`Date : ${event.event_date ?? 'À confirmer'}`),
    makeBulletBlock(`Horaire : ${event.start_time ?? 'Non précisé'}`),
    makeBulletBlock(`Tarif : ${event.price ?? 'Non précisé'}`),
  ];

  if (event.needs_clarification || !event.event_date) {
    children.push(
      makeBulletBlock(
        'Attention : informations manquantes ou à clarifier avant envoi de la newsletter.'
      )
    );
  }

  if (event.summary) {
    for (const chunk of splitTextIntoChunks(event.summary)) {
      children.push(makeParagraphBlock(chunk));
    }
  }

  children.push(makeHeading2Block('Menu / Plats mentionnés'));
  if (event.menu_details) {
    for (const chunk of splitTextIntoChunks(event.menu_details)) {
      children.push(makeParagraphBlock(chunk));
    }
  } else {
    children.push(makeParagraphBlock('Aucun plat ou menu spécifique mentionné dans cet email.'));
  }

  children.push(makeHeading2Block('Email source brut'));
  children.push(makeBulletBlock(`De : ${rawEmail.from || 'Inconnu'}`));
  children.push(makeBulletBlock(`Objet : ${rawEmail.subject || '(Sans objet)'}`));
  if (rawEmail.attachmentNames && rawEmail.attachmentNames.length > 0) {
    children.push(makeBulletBlock(`Pièces jointes : ${rawEmail.attachmentNames.join(', ')}`));
  }

  const bodyChunks = splitTextIntoChunks(rawEmail.body || '(Corps de message vide)');
  for (const chunk of bodyChunks) {
    children.push(makeParagraphBlock(chunk));
  }

  const initialChildren = children.slice(0, NOTION_MAX_CHILDREN_PER_CALL);
  const overflowChildren = children.slice(NOTION_MAX_CHILDREN_PER_CALL);

  const created = await client.pages.create({
    parent: { data_source_id: dataSourceId },
    properties,
    children: initialChildren,
  });

  if (overflowChildren.length > 0) {
    for (let i = 0; i < overflowChildren.length; i += NOTION_MAX_CHILDREN_PER_CALL) {
      await client.blocks.children.append({
        block_id: created.id,
        children: overflowChildren.slice(i, i + NOTION_MAX_CHILDREN_PER_CALL),
      });
    }
  }

  return {
    pageId: created.id,
    url: isFullPage(created) ? created.url : null,
  };
}

async function queryDuePages(
  client: Client,
  dataSourceId: string,
  todayIso: string,
  sendDateFilterMode: 'formula' | 'date'
): Promise<PageObjectResponse[]> {
  const sendDateCondition =
    sendDateFilterMode === 'formula'
      ? {
          property: NOTION_PROPS.sendDate,
          formula: { date: { on_or_before: todayIso } },
        }
      : {
          property: NOTION_PROPS.sendDate,
          date: { on_or_before: todayIso },
        };

  const pages: PageObjectResponse[] = [];
  let cursor: string | undefined;

  do {
    const res = await client.dataSources.query({
      data_source_id: dataSourceId,
      page_size: 50,
      start_cursor: cursor,
      filter: {
        and: [
          {
            property: NOTION_PROPS.status,
            select: { equals: NOTION_STATUS.TO_PREPARE },
          },
          sendDateCondition,
          {
            property: NOTION_PROPS.eventDate,
            date: { on_or_after: todayIso },
          },
        ],
      },
      sorts: [
        {
          property: NOTION_PROPS.eventDate,
          direction: 'ascending',
        },
      ],
    });

    for (const item of res.results) {
      if (isFullPage(item)) {
        pages.push(item);
      }
    }

    cursor = res.has_more && res.next_cursor ? res.next_cursor : undefined;
  } while (cursor);

  return pages;
}

export async function getEventsDueForNewsletter(todayIso: string): Promise<NotionDueEvent[]> {
  const { client, rawDbId } = getNotionConfig();
  const dataSourceId = await resolveDataSourceId(client, rawDbId);

  let pages: PageObjectResponse[];
  try {
    pages = await queryDuePages(client, dataSourceId, todayIso, 'formula');
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    const message = err instanceof Error ? err.message : '';
    const isFormulaTypeMismatch =
      code === 'validation_error' || /formula|filter|property/i.test(message);

    if (!isFormulaTypeMismatch) {
      throw err;
    }

    pages = await queryDuePages(client, dataSourceId, todayIso, 'date');
  }

  const dueEvents: NotionDueEvent[] = [];

  for (const page of pages) {
    const title = readTitleProperty(page, NOTION_PROPS.title) || 'Bleu Provence Event';
    const eventDate = readDateOrFormulaDate(page, NOTION_PROPS.eventDate);
    if (!eventDate) continue;

    // Extra defensive guard against past events
    const eventDateOnly = eventDate.slice(0, 10);
    if (eventDateOnly < todayIso) continue;

    const sendDate = readDateOrFormulaDate(page, NOTION_PROPS.sendDate);
    const eventUrl = readOptionalUrlProperty(page, NOTION_PROPS.eventUrl);
    const imageUrl = readOptionalUrlProperty(page, NOTION_PROPS.imageUrl);
    const pageContent = await readPageBlocksText(client, page.id);

    dueEvents.push({
      pageId: page.id,
      pageUrl: page.url,
      title,
      eventDate: eventDateOnly,
      sendDate: sendDate ? sendDate.slice(0, 10) : null,
      eventUrl,
      imageUrl,
      pageContent,
    });
  }

  return dueEvents;
}

export async function markEventDraftReady(pageId: string, ccCampaignId: string): Promise<void> {
  const { client } = getNotionConfig();

  await client.pages.update({
    page_id: pageId,
    properties: {
      [NOTION_PROPS.status]: {
        select: { name: NOTION_STATUS.DRAFT_READY },
      },
      [NOTION_PROPS.ccCampaignId]: {
        rich_text: [{ text: { content: ccCampaignId } }],
      },
    },
  });
}
