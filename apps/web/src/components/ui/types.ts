export interface MediaAsset {
  id: string;
  label: string;
  url: string;
  tags: string[];
  source: 'unsplash' | 'klipy';
  kind: 'cover' | 'sticker' | 'gif';
}

export type MediaSelection = Pick<MediaAsset,'url'|'label'> & {source: MediaAsset['source']|'local'};
