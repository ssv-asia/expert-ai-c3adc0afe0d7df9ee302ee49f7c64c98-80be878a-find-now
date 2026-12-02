export const NODE_KINDS = ['room', 'furniture', 'container', 'item'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export const KIND_LABEL: Record<NodeKind, string> = {
  room: 'Room / Area',
  furniture: 'Furniture / Zone',
  container: 'Box / Container',
  item: 'Item',
};

/** What a new child of a given parent kind should default to. */
export function defaultChildKind(parent: NodeKind | null): NodeKind {
  switch (parent) {
    case null:
      return 'room';
    case 'room':
      return 'furniture';
    case 'furniture':
      return 'container';
    default:
      return 'item';
  }
}

export type NodeRow = {
  id: string;
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  notes: string | null;
  /** Path relative to the app document directory (stable across app updates). */
  photo_uri: string | null;
  cutout_uri: string | null;
  qty: number;
  /** Short label like A05, auto-assigned to boxes. */
  code: string | null;
  sort: number;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
};

export type NodeWithCount = NodeRow & { child_count: number };

export type NodeInput = {
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  notes?: string | null;
  photo_uri?: string | null;
  cutout_uri?: string | null;
  qty?: number;
  tags?: string[];
};
