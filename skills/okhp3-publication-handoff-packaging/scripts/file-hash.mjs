/**
 * file-hash.mjs
 * A hash that records which version of a text file was checked. Line endings and
 * a byte order mark are set aside, so a Windows checkout does not differ.
 *
 * Skills cannot import one another, so the suite and the bundler hold identical
 * copies. A repository test keeps the copies identical.
 */
import { createHash } from 'node:crypto';

export const fileHash = (text) =>
  `sha256:${createHash('sha256').update(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')).digest('hex')}`;
