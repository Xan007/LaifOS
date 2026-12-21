export function allowedLink(value: string) {
  if (!/^(https?:\/\/|mailto:)/i.test(value) || !URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}

export function allowedImage(value: string) {
  return (
    (/^https:\/\//i.test(value) && allowedLink(value)) ||
    /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(value)
  );
}

export function allowedUpload(file: File) {
  return (
    /^image\/(png|jpeg|webp|gif)$/.test(file.type) &&
    !/\.svgz?$/i.test(file.name) &&
    file.size > 0 &&
    file.size <= 10 * 1024 ** 2
  );
}
