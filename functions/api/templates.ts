import { handleTemplatesRequest } from "../../lib/carbone-proxy";

export const onRequestGet = async (context: { request: Request }) =>
  handleTemplatesRequest(context.request);
