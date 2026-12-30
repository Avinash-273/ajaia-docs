export type ShareRole = "editor" | "viewer";
export type DocumentPermission = "owner" | ShareRole;

export interface User {
  id: string;
  name: string;
  email: string;
  roleTitle: string;
  avatarColor: string;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  title: string;
  contentHtml: string;
  ownerId: string;
  lastEditedById: string;
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentShare {
  id: string;
  documentId: string;
  userId: string;
  role: ShareRole;
  grantedById: string;
  createdAt: string;
}

export interface CollaboratorView {
  shareId: string;
  user: User;
  role: ShareRole;
  createdAt: string;
}

export interface DocumentSummary {
  id: string;
  title: string;
  excerpt: string;
  ownerId: string;
  owner: User;
  lastEditedById: string;
  lastEditedBy: User;
  permission: DocumentPermission;
  sharesCount: number;
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail {
  id: string;
  title: string;
  contentHtml: string;
  ownerId: string;
  owner: User;
  lastEditedById: string;
  lastEditedBy: User;
  permission: DocumentPermission;
  collaborators: CollaboratorView[];
  sourceFileName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSnapshot {
  users: User[];
  documents: DocumentRecord[];
  shares: DocumentShare[];
}
