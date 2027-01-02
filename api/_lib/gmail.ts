import * as cheerio from 'cheerio';
import { google, type gmail_v1 } from 'googleapis';

export const DEFAULT_PROCESSED_LABEL = 'Traite-Notion';
const DEFAULT_MAX_RESULTS = 25;

export interface EventEmail {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  date: string;
  body: string;
  attachmentNames: string[];
}

function getGmailClient(): gmail_v1.Gmail {
  const clientId = process.env.GMAIL_CLIENT_ID?.trim();
  const clientSecret = process.env.GMAIL_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GMAIL_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      'Configuration Gmail incomplète : définissez GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET et GMAIL_REFRESH_TOKEN.'
    );
  }

  const oauth2Client = new google.auth.OAuth2(clientId, clientSecret);
  oauth2Client.setCredentials({ refresh_token: refreshToken });

  return google.gmail({ version: 'v1', auth: oauth2Client });
}

export function getAllowedEventSenders(): string[] {
  const raw = process.env.EVENT_SENDER_EMAILS?.trim() ?? '';
  return raw
    .split(/[,;\n]+/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function decodeBase64Url(data: string | null | undefined): string {
  if (!data) return '';
  try {
    return Buffer.from(data, 'base64url').toString('utf8');
  } catch {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf8');
  }
}

function stripHtmlToPlainText(html: string): string {
  if (!html.trim()) return '';
  const $ = cheerio.load(html);
  $('script, style, head, noscript, iframe, svg').remove();
  $('br').replaceWith('\n');
  $('p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote').each((_, el) => {
    $(el).append('\n');
  });

  return $.text()
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getHeaderValue(
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
  name: string
): string {
  if (!headers) return '';
  const target = name.toLowerCase();
  const found = headers.find((h) => h.name?.toLowerCase() === target);
  return found?.value?.trim() ?? '';
}

interface ExtractedMimePayload {
  plainParts: string[];
  htmlParts: string[];
  attachmentNames: Set<string>;
}

function walkMimePart(
  part: gmail_v1.Schema$MessagePart | undefined,
  acc: ExtractedMimePayload
): void {
  if (!part) return;

  const filename = part.filename?.trim();
  if (filename) {
    acc.attachmentNames.add(filename);
  }

  const mimeType = (part.mimeType ?? '').toLowerCase();
  if (mimeType === 'text/plain' && part.body?.data) {
    const decoded = decodeBase64Url(part.body.data).trim();
    if (decoded) acc.plainParts.push(decoded);
  } else if (mimeType === 'text/html' && part.body?.data) {
    const decoded = decodeBase64Url(part.body.data).trim();
    if (decoded) acc.htmlParts.push(decoded);
  }

  if (Array.isArray(part.parts)) {
    for (const child of part.parts) {
      walkMimePart(child, acc);
    }
  }
}

function extractBodyAndAttachments(payload: gmail_v1.Schema$MessagePart | undefined): {
  body: string;
  attachmentNames: string[];
} {
  const acc: ExtractedMimePayload = {
    plainParts: [],
    htmlParts: [],
    attachmentNames: new Set<string>(),
  };

  walkMimePart(payload, acc);

  let body = '';
  if (acc.plainParts.length > 0) {
    body = acc.plainParts.join('\n\n').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  } else if (acc.htmlParts.length > 0) {
    body = acc.htmlParts
      .map((html) => stripHtmlToPlainText(html))
      .filter(Boolean)
      .join('\n\n');
  } else if (payload?.body?.data) {
    const raw = decodeBase64Url(payload.body.data).trim();
    body = /<[a-z][\s\S]*>/i.test(raw) ? stripHtmlToPlainText(raw) : raw;
  }

  return {
    body,
    attachmentNames: Array.from(acc.attachmentNames),
  };
}

export async function ensureLabel(labelName: string = DEFAULT_PROCESSED_LABEL): Promise<string> {
  const gmail = getGmailClient();
  const cleanName = labelName.trim() || DEFAULT_PROCESSED_LABEL;

  const listRes = await gmail.users.labels.list({ userId: 'me' });
  const existing = (listRes.data.labels ?? []).find(
    (label) => label.name?.toLowerCase() === cleanName.toLowerCase()
  );

  if (existing?.id) {
    return existing.id;
  }

  const created = await gmail.users.labels.create({
    userId: 'me',
    requestBody: {
      name: cleanName,
      labelListVisibility: 'labelShow',
      messageListVisibility: 'show',
    },
  });

  if (!created.data.id) {
    throw new Error(`Impossible de créer le libellé Gmail "${cleanName}".`);
  }

  return created.data.id;
}

export async function applyLabelToMessage(messageId: string, labelId: string): Promise<void> {
  const gmail = getGmailClient();
  await gmail.users.messages.modify({
    userId: 'me',
    id: messageId,
    requestBody: {
      addLabelIds: [labelId],
    },
  });
}

export async function fetchUnprocessedEventEmails(options?: {
  labelName?: string;
  maxResults?: number;
}): Promise<EventEmail[]> {
  const senders = getAllowedEventSenders();
  if (senders.length === 0) {
    throw new Error(
      'EVENT_SENDER_EMAILS manquant : renseignez au moins une adresse expéditrice (séparées par des virgules).'
    );
  }

  const gmail = getGmailClient();
  const labelName = options?.labelName?.trim() || DEFAULT_PROCESSED_LABEL;
  const maxResults = Math.min(Math.max(options?.maxResults ?? DEFAULT_MAX_RESULTS, 1), 50);

  const fromClauses = senders.map((sender) => `from:${sender}`).join(' OR ');
  const quotedLabel = /\s/.test(labelName) ? `"${labelName}"` : labelName;
  const query = `(${fromClauses}) -label:${quotedLabel} newer_than:14d`;

  const messageRefs: gmail_v1.Schema$Message[] = [];
  let pageToken: string | undefined;

  while (messageRefs.length < maxResults) {
    const listRes = await gmail.users.messages.list({
      userId: 'me',
      q: query,
      maxResults: maxResults - messageRefs.length,
      pageToken,
    });

    const batch = listRes.data.messages ?? [];
    messageRefs.push(...batch);

    pageToken = listRes.data.nextPageToken ?? undefined;
    if (!pageToken || batch.length === 0) {
      break;
    }
  }

  const emails: EventEmail[] = [];

  for (const ref of messageRefs) {
    if (!ref.id) continue;
    const msgRes = await gmail.users.messages.get({
      userId: 'me',
      id: ref.id,
      format: 'full',
    });

    const msg = msgRes.data;
    const headers = msg.payload?.headers;
    const { body, attachmentNames } = extractBodyAndAttachments(msg.payload);

    emails.push({
      id: msg.id ?? ref.id,
      threadId: msg.threadId ?? ref.threadId ?? '',
      from: getHeaderValue(headers, 'From'),
      subject: getHeaderValue(headers, 'Subject') || '(Sans objet)',
      date: getHeaderValue(headers, 'Date'),
      body,
      attachmentNames,
    });
  }

  return emails;
}
