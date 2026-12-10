// Normalize LangChain message content (string or multi-part array) to text.
export const contentToText = (content) => {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }

        return part?.text ?? part?.content ?? "";
      })
      .join("");
  }

  if (content && typeof content === "object" && typeof content.text === "string") {
    return content.text;
  }

  return "";
};

export const abortError = () => {
  const error = new Error("Generation aborted");
  error.name = "AbortError";
  return error;
};
