/** What one save can carry. The host refuses requests over 4.5 MB before the app ever sees them. */
export const MAX_UPLOAD = 4 * 1024 * 1024;

type Sized = { size: number };
export const weight = (files: Sized[]) => files.reduce((n, f) => n + f.size, 0);
export const fileSize = (n: number) =>
  n < 1_000_000 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1_048_576).toFixed(1)} MB`;
export const tooBig = (files: Sized[]) =>
  files.length === 1
    ? `This file is ${fileSize(files[0].size)}, and the limit is 4 MB. Add a smaller copy.`
    : `These come to ${fileSize(weight(files))}. Save up to 4 MB at a time, then add the rest.`;
