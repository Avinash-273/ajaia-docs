import { DocumentEditorView } from "@/components/DocumentEditorView";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <DocumentEditorView documentId={id} />;
}
