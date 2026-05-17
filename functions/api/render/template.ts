import { handleRenderTemplateRequest } from "../../../lib/carbone-proxy";

export const onRequestPost = async (context: { request: Request }) =>
  handleRenderTemplateRequest(context.request);
