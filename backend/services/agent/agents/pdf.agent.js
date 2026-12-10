const NOTE =
  "PDF analysis needs document upload support that is not configured in this environment yet. Please describe the document or paste the relevant text, and I can still help.";

export const pdfAgent = async (params = {}) => ({
  ...params,
  aiResponse: NOTE,
});
