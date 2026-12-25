/* The Playwright path of Upload screenshots: Check sends the archive once as a dry run the
   installation keeps (`dryRun=true&keep=true`); Import publishes that kept check by its id, so the
   archive is never sent twice. Both carry the session's CSRF token. */
import {
  checkImportResponse,
  checkUploadStatus,
  type ImportResponse,
  type UploadStatus,
} from '@beetle-design/contracts';
import { csrfToken, getJson, write } from '../../../app/api.js';
import { untilChecked } from './send.js';

export interface ImportFields {
  project: string;
  revision: string;
  /** Where a new project goes. */
  organisation?: string;
}

/** Sends the .zip for a kept dry run: counts, notes and a `staged` id, nothing published. */
export async function checkPlaywright(file: Blob, fields: ImportFields, signal?: AbortSignal): Promise<ImportResponse> {
  const csrf = await csrfToken();
  const query = new URLSearchParams({ ...fields, dryRun: 'true', keep: 'true' });
  const init = { method: 'POST', csrf, body: file, headers: { 'content-type': 'application/zip' } };
  return write(`/imports/playwright?${query.toString()}`, signal ? { ...init, signal } : init, checkImportResponse);
}

/** Publishes a kept check once: 202 with the upload, which then follows the upload's own steps. */
export async function publishStaged(id: string): Promise<ImportResponse> {
  const csrf = await csrfToken();
  return write(`/imports/staged/${encodeURIComponent(id)}`, { method: 'POST', csrf }, checkImportResponse);
}

/** The upload's final status once its images are checked. */
export async function followUpload(id: string, every?: number): Promise<UploadStatus> {
  return untilChecked(await getJson(`/uploads/${id}`, checkUploadStatus), every);
}
