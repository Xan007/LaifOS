export async function qrImage(link: string) {
  const { default: qr } = await import('qrcode');
  const svg = await qr.toString(link, { type: 'svg', margin: 4 });
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
