import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.API_KEY;
// Initialize blindly; if no key, methods will fail gracefully or throw, handled by caller.
const ai = new GoogleGenAI({ apiKey: apiKey || '' });

export const generateSmartCaption = async (base64Image: string): Promise<string> => {
  if (!apiKey) return "Add a caption...";
  
  try {
    const model = 'gemini-2.5-flash';
    // Clean base64 string if it has data prefix
    const cleanBase64 = base64Image.replace(/^data:image\/(png|jpeg|jpg|webp);base64,/, "");

    const response = await ai.models.generateContent({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: 'image/jpeg' // Assuming jpeg/png for simplicity
            }
          },
          {
            text: "Write a short, engaging, and trendy social media caption for this photo. Include relevant emojis and hashtags. Keep it under 280 characters."
          }
        ]
      }
    });

    return response.text || "";
  } catch (error) {
    console.error("Gemini Caption Error:", error);
    return "";
  }
};

export const generateReplySuggestion = async (messageHistory: {role: 'user' | 'model', text: string}[]): Promise<string> => {
  if (!apiKey) return "";

  try {
    const prompt = "Suggest a short, casual reply to the last message in this conversation between two friends.";
    // Format history for context
    const conversation = messageHistory.map(m => `${m.role === 'user' ? 'Friend' : 'Me'}: ${m.text}`).join('\n');
    
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Context:\n${conversation}\n\nTask: ${prompt}`
    });

    return response.text || "";
  } catch (error) {
    console.error("Gemini Chat Error:", error);
    return "";
  }
};
