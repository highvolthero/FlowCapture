export async function downloadExtensionZip(): Promise<void> {
  const response = await fetch('./flowcapture-extension.zip', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Download failed (HTTP ${response.status}).`);
  }

  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Verify PKZIP magic bytes (0x50 0x4B) so an HTML fallback/redirect is never saved as a .zip
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error(
      'The server returned a non-archive response. Run "npm run build" locally and load the dist/ folder in chrome://extensions.'
    );
  }

  const blob = new Blob([bytes], {type: 'application/zip'});
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = 'flowcapture-extension.zip';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
}
