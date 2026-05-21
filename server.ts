import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables from .env into process.env for local development
dotenv.config();
const app = express();
const PORT = 3000;

app.use(express.json());

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

const JSON2VIDEO_API_URL = "https://api.json2video.com/v2/movies";

// 1. Generate json2video payload using Gemini
async function getJson2VideoPayload(prompt: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Transform this user video request into a complete, high-quality JSON payload for the json2video.com API.
      
      User Request: "${prompt}"
      
      Technical Requirements:
      - resolution: "hd" (1280x720)
      - total duration: 6-10 seconds
      - number of scenes: exactly 2
      - elements: use combinations of "text" and "image" only.
      
      Element properties:
      1. "text": 
         - text: The message
         - position: "center-center"
         - settings: { "font-family": "Oswald", "font-size": "80px", "color": "#ffffff" }
      2. "image": 
         - src: public https URL
         - resize: "cover"
      
      Return ONLY valid JSON.`,
      config: {
        responseMimeType: "application/json",
        maxOutputTokens: 2048,
        temperature: 0.2,
        responseSchema: {
          type: Type.OBJECT,
          required: ["scenes", "resolution"],
          properties: {
            resolution: { type: Type.STRING },
            quality: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ["elements", "duration", "background-color"],
                properties: {
                  duration: { type: Type.NUMBER },
                  "background-color": { type: Type.STRING },
                  elements: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      required: ["type"],
                      properties: {
                        type: { type: Type.STRING },
                        text: { type: Type.STRING },
                        src: { type: Type.STRING },
                        position: { type: Type.STRING },
                        resize: { type: Type.STRING },
                        settings: {
                          type: Type.OBJECT,
                          properties: {
                            "font-family": { type: Type.STRING },
                            "font-size": { type: Type.STRING },
                            color: { type: Type.STRING },
                            style: { type: Type.STRING }
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    const text = response.text || (response.candidates?.[0]?.content?.parts?.[0] as any)?.text;
    
    if (!text) {
      throw new Error("Gemini returned an empty response.");
    }

    // Extract JSON block using regex to handle potential markdown or extra text
    const jsonMatch = text.match(/```json\n?([\s\S]*?)\n?```/) || text.match(/{[\s\S]*}/);
    const cleanJson = (jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text).trim();
    
    try {
      const payload = JSON.parse(cleanJson);
      
      // Default to HD if not set
      payload.resolution = "hd";

      payload.scenes.forEach((scene: any) => {
        scene.elements.forEach((el: any) => {
          if (el.type === 'text') {
            el.position = el.position || 'center-center';
            el.settings = el.settings || {};
            el.settings['font-family'] = el.settings['font-family'] || 'Oswald';
            el.settings['font-size'] = el.settings['font-size'] || '80px';
            el.settings.color = el.settings.color || '#ffffff';
            
            // Ensure font-size has 'px' suffix
            if (typeof el.settings['font-size'] === 'number') {
               el.settings['font-size'] = `${el.settings['font-size']}px`;
            } else if (!el.settings['font-size'].endsWith('px')) {
               el.settings['font-size'] = `${el.settings['font-size']}px`;
            }

          } else if (el.type === 'image') {
            el.resize = el.resize || 'cover';
            if (!el.src || !el.src.startsWith('http')) {
              el.src = 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1280';
            }
          }
        });
      });

      return payload;
    } catch (parseError) {
      console.error("Malformed AI JSON:", cleanJson);
      throw new Error("AI generated malformed JSON payload.");
    }
  } catch (error: any) {
    console.error("Error in getJson2VideoPayload:", error);
    throw error;
  }
}

// 2. Start Video Generation
app.post("/api/generate-video", async (req, res) => {
  try {
    const { prompt } = req.body;
    
    if (!process.env.JSON2VIDEO_API_KEY) {
      return res.status(401).json({ error: "Missing JSON2VIDEO_API_KEY. Please set it in your environment variables." });
    }

    // Get payload from Gemini
    const payload = await getJson2VideoPayload(prompt);
    console.log("Gemini Generated Payload:", JSON.stringify(payload, null, 2));

    // Send to json2video
    const j2vRes = await fetch(JSON2VIDEO_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": process.env.JSON2VIDEO_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const j2vData = await j2vRes.json();
    if (!j2vData.success) {
      throw new Error(j2vData.message || "json2video rejected the request. Check your API quota and payload format.");
    }

    res.json({ operationName: j2vData.project });
  } catch (error: any) {
    console.error("Critical Generation Error:", error);
    res.status(500).json({ error: error.message });
  }
});

// 3. Poll Operation Status
app.post("/api/video-status", async (req, res) => {
  try {
    const { operationName } = req.body;
    
    if (!process.env.JSON2VIDEO_API_KEY) {
      throw new Error("JSON2VIDEO_API_KEY is not set");
    }

    const j2vRes = await fetch(`${JSON2VIDEO_API_URL}?project=${operationName}`, {
      headers: {
        "x-api-key": process.env.JSON2VIDEO_API_KEY
      }
    });

    const data = await j2vRes.json();
    if (!data.success) {
       throw new Error(data.message || "Failed to get project status");
    }

    const movie = data.movie;
    res.json({ 
      done: movie.status === "done", 
      status: movie.status,
      error: movie.status === "error" ? { message: movie.message } : null
    });
  } catch (error: any) {
    console.error("Error polling video status:", error);
    res.status(500).json({ error: error.message });
  }
});

// 4. Download/Stream Video
app.get("/api/video-download", async (req, res) => {
  try {
    const { operationName } = req.query;
    if (!operationName) {
      return res.status(400).json({ error: "operationName is required" });
    }

    if (!process.env.JSON2VIDEO_API_KEY) {
      throw new Error("JSON2VIDEO_API_KEY is not set");
    }

    const j2vStatusRes = await fetch(`${JSON2VIDEO_API_URL}?project=${operationName}`, {
      headers: {
        "x-api-key": process.env.JSON2VIDEO_API_KEY
      }
    });
    const statusData = await j2vStatusRes.json();
    
    if (!statusData.success || statusData.movie.status !== "done") {
      return res.status(400).json({ error: "Video not ready or project failed" });
    }

    const videoUrl = statusData.movie.url;
    const videoRes = await fetch(videoUrl);

    if (!videoRes.ok) {
        throw new Error(`Failed to fetch video from upstream: ${videoRes.statusText}`);
    }

    res.setHeader('Content-Type', 'video/mp4');
    
    const reader = videoRes.body?.getReader();
    if (!reader) throw new Error("No reader found on video response body");

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(value);
    }
    res.end();

  } catch (error: any) {
    console.error("Error downloading video:", error);
    res.status(500).json({ error: error.message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
