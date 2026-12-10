const NOTE =
  "Presentation generation needs artifact/file support that is not configured in this environment yet. I can still draft the slide outline and content in Markdown.";

export const pptAgent = async (params = {}) => ({
  ...params,
  aiResponse: NOTE,
});
