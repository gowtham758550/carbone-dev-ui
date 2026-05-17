import { handleRenderByIdRequest } from "../../../lib/carbone-proxy";

export const onRequestPost = async (context: {
  request: Request;
  params: { templateId?: string };
}) => {
  const id = context.params.templateId;
  if (!id) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  return handleRenderByIdRequest(context.request, id);
};
