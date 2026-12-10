const NOTE =
  "This capability needs file or media support that is not configured in this environment yet. Please describe your goal in text and I can still help.";

export const visionAgent = async (params = {}) => ({
  ...params,
  aiResponse: NOTE,
});
