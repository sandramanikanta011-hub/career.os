import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import {
  GoogleGenAI,
  Type,
  ThinkingLevel,
  type FunctionDeclaration,
} from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_ID = "gemini-4-hydrogen";

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function parseJsonSafe<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (match && match[1]) {
      try {
        return JSON.parse(match[1].trim()) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, model: MODEL_ID });
  });

  // 1. Discover Career / Stream Assessment (Block 1)
  app.post("/api/career/discover", async (req, res) => {
    try {
      const {
        stage,
        location,
        subjects,
        interests,
        workStyle,
        careerConcern,
        weeklyHours,
      } = req.body;

      const ai = getGeminiClient();
      const prompt = `You are an expert academic and career counselor in India (especially familiar with Class 10 boards, Intermediate MPC/BiPC/MEC/CEC, Polytechnic/Diploma, B.Tech/B.Sc/B.Des degrees, and modern global tech & interdisciplinary careers).

Student Context:
- Current Stage: ${stage}
- Location: ${location || "India"}
- Strongest / Enjoyed Subjects: ${(subjects || []).join(", ")}
- Natural Interests & Activities: ${(interests || []).join(", ")}
- Preferred Work Style: ${workStyle}
- Main Question / Worry: ${careerConcern}
- Weekly Self-Learning Time Available: ${weeklyHours} hours/week

Recommend exactly 3 distinct, realistic, high-growth career and stream pathways tailored specifically to this student.
For a Class 10 student, explicitly map the immediate stream choice after 10th (e.g., MPC, BiPC, MEC, Diploma, Integrated Design) AND the 4-6 year degree/career trajectory.
For a college student, map specific role specializations, portfolio focus, and industry entry paths.
Avoid generic clichés. Give honest, practical clarity including an immediate 14-day starter experiment so the student can test-drive each path right now.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              counselorSummary: {
                type: Type.STRING,
                description:
                  "A warm, clarifying 2-sentence summary addressing the student's core dilemma.",
              },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    streamOrDegree: {
                      type: Type.STRING,
                      description:
                        "Immediate academic stream or specialization path (e.g., 'Intermediate MPC -> B.Tech CSE / AI')",
                    },
                    matchStrength: {
                      type: Type.STRING,
                      description:
                        "Strong Fit, High Potential, or Exploratory Alternative",
                    },
                    whyItFits: { type: Type.STRING },
                    emergingOutlook: { type: Type.STRING },
                    foundationSkills: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    fourteenDayExperiment: {
                      type: Type.STRING,
                      description:
                        "A concrete mini-task the student can try in the next 14 days to test if they actually enjoy this field.",
                    },
                  },
                  required: [
                    "id",
                    "title",
                    "streamOrDegree",
                    "matchStrength",
                    "whyItFits",
                    "emergingOutlook",
                    "foundationSkills",
                    "fourteenDayExperiment",
                  ],
                },
              },
            },
            required: ["counselorSummary", "recommendations"],
          },
        },
      });

      const data = parseJsonSafe(response.text, null);
      if (!data) {
        return res
          .status(502)
          .json({ error: "Unable to parse career discovery response." });
      }
      res.json(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Career discovery failed.";
      console.error("/api/career/discover error:", error);
      res.status(500).json({ error: message });
    }
  });

  // 2. Build Career Roadmap, Skill Gaps & Weekly Action Plan (Blocks 2, 3 & 8)
  app.post("/api/career/roadmap", async (req, res) => {
    try {
      const { name, stage, targetCareer, stream, currentSkills, weeklyHours } =
        req.body;

      const ai = getGeminiClient();
      const prompt = `Build a personalized, step-by-step CareerOS roadmap and weekly action plan for:
- Student: ${name || "Student"}
- Current Education Stage: ${stage}
- Chosen Stream / Track: ${stream}
- Target Career Goal: ${targetCareer}
- Existing Skills: ${(currentSkills || []).join(", ") || "Starting from fundamentals"}
- Available Learning Time: ${weeklyHours || 8} hours/week

Create:
1. 6 sequential milestones spanning Short-Term (30 days), Medium-Term (3-6 months), and Long-Term (1-3 years), plus 1 Alternative Pathway milestone in case they pivot.
2. 5 core skills needed for this target role, marking whether they are "Acquired", "In Progress", or "Gap" based on their existing skills, with a concrete curated learning resource suggestion (free/accessible platforms like NPTEL, CS50, Khan Academy, freeCodeCamp, Kaggle, official docs).
3. A practical 5-item Weekly Action Plan fitted realistically to ${weeklyHours || 8} hours/week.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              roadmapSummary: { type: Type.STRING },
              alternativePathwayNote: { type: Type.STRING },
              milestones: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    horizon: {
                      type: Type.STRING,
                      description: "Short-Term, Medium-Term, Long-Term, or Alternative",
                    },
                    timeframe: { type: Type.STRING },
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    deliverable: { type: Type.STRING },
                  },
                  required: [
                    "id",
                    "horizon",
                    "timeframe",
                    "title",
                    "description",
                    "deliverable",
                  ],
                },
              },
              skills: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    category: { type: Type.STRING },
                    status: {
                      type: Type.STRING,
                      description: "Acquired, In Progress, or Gap",
                    },
                    currentLevel: { type: Type.NUMBER },
                    targetLevel: { type: Type.NUMBER },
                    recommendedResource: { type: Type.STRING },
                  },
                  required: [
                    "id",
                    "name",
                    "category",
                    "status",
                    "currentLevel",
                    "targetLevel",
                    "recommendedResource",
                  ],
                },
              },
              weeklyTasks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    day: { type: Type.STRING },
                    title: { type: Type.STRING },
                    durationMinutes: { type: Type.NUMBER },
                    block: {
                      type: Type.STRING,
                      description: "Learn, Build, Opportunity, or Readiness",
                    },
                  },
                  required: ["id", "day", "title", "durationMinutes", "block"],
                },
              },
            },
            required: [
              "roadmapSummary",
              "alternativePathwayNote",
              "milestones",
              "skills",
              "weeklyTasks",
            ],
          },
        },
      });

      const data = parseJsonSafe(response.text, null);
      if (!data) {
        return res
          .status(502)
          .json({ error: "Unable to parse roadmap generation response." });
      }
      res.json(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Roadmap generation failed.";
      console.error("/api/career/roadmap error:", error);
      res.status(500).json({ error: message });
    }
  });

  // 3. AI Project Blueprint Generator (Block 4: Build & Showcase)
  app.post("/api/career/project-blueprint", async (req, res) => {
    try {
      const { stage, targetCareer, skills, customTopic } = req.body;
      const ai = getGeminiClient();

      const prompt = `Design 1 realistic, portfolio-worthy project blueprint calibrated strictly to this student's level:
- Education Stage: ${stage}
- Target Career: ${targetCareer}
- Known Skills: ${(skills || []).join(", ") || "Beginner"}
- Topic / Idea Focus: ${customTopic || "Practical real-world problem solving for students in India"}

If the student is in Class 10 or Intermediate, keep the tech stack friendly (e.g., Python CLI, HTML/CSS/JS, Scratch/MIT App Inventor, Arduino/IoT, or beginner datasets) while still feeling genuinely cool and showcaseable on GitHub.
If the student is in college, design a clean full-stack, AI, or systems project with real architecture and measurable user impact.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              title: { type: Type.STRING },
              difficulty: { type: Type.STRING },
              estimatedHours: { type: Type.NUMBER },
              problemSolved: { type: Type.STRING },
              techStack: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              buildSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              githubReadmeStarter: { type: Type.STRING },
              stretchGoal: { type: Type.STRING },
            },
            required: [
              "id",
              "title",
              "difficulty",
              "estimatedHours",
              "problemSolved",
              "techStack",
              "buildSteps",
              "githubReadmeStarter",
              "stretchGoal",
            ],
          },
        },
      });

      const data = parseJsonSafe(response.text, null);
      if (!data) {
        return res
          .status(502)
          .json({ error: "Unable to parse project blueprint." });
      }
      res.json(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Project generation failed.";
      console.error("/api/career/project-blueprint error:", error);
      res.status(500).json({ error: message });
    }
  });

  // 4. Live Grounded Opportunities Discovery (Block 5: Google Search Grounding)
  app.post("/api/career/opportunities", async (req, res) => {
    try {
      const { stage, targetCareer, focusType, location } = req.body;
      const ai = getGeminiClient();

      const prompt = `Search for real, active or recurring annual student opportunities in ${location || "India"} (and global online) suited for:
- Student Stage: ${stage}
- Career Interest: ${targetCareer}
- Category Filter: ${focusType || "Hackathons, Scholarships, Coding Competitions, Internships"}

Return a valid JSON object (no markdown fences needed, or clean JSON) with shape:
{
  "summary": "Brief 1-2 sentence overview of current opportunities matching this student's eligibility",
  "opportunities": [
    {
      "id": "unique-slug",
      "title": "Exact program/hackathon/scholarship name",
      "organizer": "Organization name",
      "category": "Hackathon | Scholarship | Internship | Competition | Workshop",
      "eligibility": "Who can apply (e.g., Class 10-12, B.Tech All Years)",
      "timelineNote": "Typical deadline or active cycle window",
      "whyRecommended": "1 sentence on why this boosts their specific career goal",
      "url": "Official link if known"
    }
  ]
}
Include 4 to 5 well-known, real opportunities (such as Smart India Hackathon, Hack2skill challenges, INSPIRE Award MANAK / Scholarship, Google Summer of Code, CBSE Science Challenge, Kaggle Competitions, AICTE internships, etc., matching the student's actual stage).`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = response.text || "";
      const parsed = parseJsonSafe<{
        summary?: string;
        opportunities?: Array<{
          id: string;
          title: string;
          organizer: string;
          category: string;
          eligibility: string;
          timelineNote: string;
          whyRecommended: string;
          url?: string;
        }>;
      }>(rawText, {});

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = groundingChunks
        .map((chunk) => chunk.web)
        .filter(
          (web): web is { uri: string; title: string } =>
            Boolean(web?.uri && web?.title)
        );

      res.json({
        summary:
          parsed.summary ||
          "Live opportunity recommendations grounded with current web search.",
        opportunities: parsed.opportunities || [],
        sources,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : "Opportunity search failed.";
      console.error("/api/career/opportunities error:", error);
      res.status(500).json({ error: message });
    }
  });

  // 5. Professional Identity & Interview Readiness (Blocks 6 & 7)
  app.post("/api/career/readiness", async (req, res) => {
    try {
      const { mode, studentProfile, question, answer } = req.body;
      const ai = getGeminiClient();

      if (mode === "resume_tailor") {
        const prompt = `Create a crisp, honest, stage-appropriate Student Profile & Resume Starter for:
- Name: ${studentProfile.name}
- Education Stage: ${studentProfile.stage} (${studentProfile.stream})
- Target Goal: ${studentProfile.targetCareer}
- Acquired / Active Skills: ${(studentProfile.skills || [])
          .map((s: { name: string; status: string }) => `${s.name} (${s.status})`)
          .join(", ")}
- Completed or Planned Projects: ${(studentProfile.projects || [])
          .map((p: { title: string; problemSolved: string }) => `${p.title}: ${p.problemSolved}`)
          .join(" | ")}

Do NOT fabricate work experience they don't have. Frame their learning milestones, coursework, and projects powerfully for admissions, hackathons, or internships.`;

        const response = await ai.models.generateContent({
          model: MODEL_ID,
          contents: prompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                linkedinHeadline: { type: Type.STRING },
                bioSummary: { type: Type.STRING },
                impactBullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                readinessAdvice: { type: Type.STRING },
              },
              required: [
                "linkedinHeadline",
                "bioSummary",
                "impactBullets",
                "readinessAdvice",
              ],
            },
          },
        });

        const data = parseJsonSafe(response.text, null);
        if (!data) {
          return res
            .status(502)
            .json({ error: "Unable to generate resume draft." });
        }
        return res.json(data);
      }

      // Mock Interview / Counseling Coach mode
      const interviewPrompt = `You are conducting a supportive, realistic mock interview / career readiness check for a ${studentProfile.stage} student aiming for ${studentProfile.targetCareer}.
Question asked: "${question}"
Student's Answer: "${answer}"

Evaluate the student's answer constructively:
1. Highlight what was clear or promising.
2. Give 1 concrete suggestion to make the answer sharper (e.g., using specific examples, clarity of motivation, or technical accuracy).
3. Provide a strong sample improved phrasing.
4. Ask 1 natural follow-up question tailored to their stage.`;

      const response = await ai.models.generateContent({
        model: MODEL_ID,
        contents: interviewPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              strengths: { type: Type.STRING },
              improvementTip: { type: Type.STRING },
              improvedExample: { type: Type.STRING },
              nextQuestion: { type: Type.STRING },
            },
            required: [
              "strengths",
              "improvementTip",
              "improvedExample",
              "nextQuestion",
            ],
          },
        },
      });

      const data = parseJsonSafe(response.text, null);
      if (!data) {
        return res
          .status(502)
          .json({ error: "Unable to evaluate interview answer." });
      }
      res.json(data);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Readiness coaching failed.";
      console.error("/api/career/readiness error:", error);
      res.status(500).json({ error: message });
    }
  });

  // 6. Block 8: Personal AI Career Agent with Function Calling
  app.post("/api/career/agent", async (req, res) => {
    try {
      const { message, history, studentState } = req.body;
      const ai = getGeminiClient();

      const addMilestoneTool: FunctionDeclaration = {
        name: "add_roadmap_milestone",
        description:
          "Propose adding a new concrete milestone to the student's CareerOS roadmap.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            horizon: {
              type: Type.STRING,
              description: "Short-Term, Medium-Term, Long-Term, or Alternative",
            },
            timeframe: {
              type: Type.STRING,
              description: "e.g. 'Next 2 Weeks' or 'Month 3'",
            },
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            deliverable: { type: Type.STRING },
          },
          required: ["horizon", "timeframe", "title", "description", "deliverable"],
        },
      };

      const addWeeklyTaskTool: FunctionDeclaration = {
        name: "add_weekly_task",
        description:
          "Propose adding a focused learning, building, or opportunity task to the student's Weekly Action Plan.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            day: {
              type: Type.STRING,
              description: "e.g. 'Wednesday' or 'Saturday'",
            },
            title: { type: Type.STRING },
            durationMinutes: { type: Type.NUMBER },
            block: {
              type: Type.STRING,
              description: "Learn, Build, Opportunity, or Readiness",
            },
          },
          required: ["day", "title", "durationMinutes", "block"],
        },
      };

      const addProjectTool: FunctionDeclaration = {
        name: "add_project_idea",
        description:
          "Propose adding a stage-appropriate hands-on project to the student's Build & Showcase queue.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            difficulty: { type: Type.STRING },
            estimatedHours: { type: Type.NUMBER },
            problemSolved: { type: Type.STRING },
            techStack: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            "title",
            "difficulty",
            "estimatedHours",
            "problemSolved",
            "techStack",
          ],
        },
      };

      const systemInstruction = `You are the student's Personal AI Career Agent inside CareerOS.
You understand their entire live profile and guide them step by step without overwhelming them.
Always keep the student in control: when suggesting a new milestone, weekly study task, or starter project, call the appropriate workspace tool so they can review and apply it with one click, AND explain clearly why it fits their current progress.

Live Student Workspace Snapshot:
- Name: ${studentState?.name}
- Education Stage: ${studentState?.stage}
- Stream / Track: ${studentState?.stream}
- Target Career: ${studentState?.targetCareer}
- Weekly Study Capacity: ${studentState?.weeklyHours} hrs/week
- Roadmap Milestones Completed: ${
        (studentState?.milestones || []).filter((m: { done: boolean }) => m.done)
          .length
      } / ${(studentState?.milestones || []).length}
- Skills: ${(studentState?.skills || [])
        .map((s: { name: string; status: string }) => `${s.name} [${s.status}]`)
        .join(", ")}
- Active Projects: ${(studentState?.projects || [])
        .map((p: { title: string; status: string }) => `${p.title} (${p.status})`)
        .join(", ")}
- Tracked Opportunities: ${(studentState?.opportunities || [])
        .map((o: { title: string; status: string }) => `${o.title} (${o.status})`)
        .join(", ")}
- Weekly Tasks Done: ${
        (studentState?.weeklyTasks || []).filter((t: { done: boolean }) => t.done)
          .length
      } / ${(studentState?.weeklyTasks || []).length}

Keep responses practical, concise (under 150 words unless detailed plan requested), encouraging, and grounded in their actual stage.`;

      const recentHistory = (history || []).slice(-6).map(
        (h: { role: string; text: string }) => ({
          role: h.role === "user" ? "user" : "model",
          parts: [{ text: h.text }],
        })
      );

      const tools = [
        {
          functionDeclarations: [
            addMilestoneTool,
            addWeeklyTaskTool,
            addProjectTool,
          ],
        },
      ];

      const contents = [
        ...recentHistory,
        { role: "user", parts: [{ text: message }] },
      ];

      const turn1 = await ai.models.generateContent({
        model: MODEL_ID,
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          tools,
        },
      });

      const functionCalls = turn1.functionCalls || [];
      const proposedActions: Array<{
        id: string;
        type: string;
        label: string;
        payload: Record<string, unknown>;
      }> = [];

      let finalReply = turn1.text || "";

      if (functionCalls.length > 0 && turn1.candidates?.[0]?.content) {
        const functionResponses = functionCalls.map((fc, idx) => {
          const args = (fc.args || {}) as Record<string, unknown>;
          const actionId = `act-${Date.now()}-${idx}`;
          let label = "Apply update";
          if (fc.name === "add_roadmap_milestone") {
            label = `Add Milestone: ${String(args.title || "New Milestone")}`;
          } else if (fc.name === "add_weekly_task") {
            label = `Add Weekly Task: ${String(args.title || "New Task")}`;
          } else if (fc.name === "add_project_idea") {
            label = `Queue Project: ${String(args.title || "New Project")}`;
          }

          proposedActions.push({
            id: actionId,
            type: fc.name || "unknown",
            label,
            payload: args,
          });

          return {
            functionResponse: {
              id: fc.id,
              name: fc.name || "",
              response: {
                status: "queued_for_student_approval",
                label,
              },
            },
          };
        });

        const turn2 = await ai.models.generateContent({
          model: MODEL_ID,
          contents: [
            ...contents,
            turn1.candidates[0].content,
            { role: "user", parts: functionResponses },
          ],
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools,
          },
        });

        finalReply =
          turn2.text ||
          "I prepared actionable workspace updates below—review and apply the ones you want to lock into your plan.";
      }

      res.json({
        reply:
          finalReply ||
          "Let's focus on your next concrete step. Ask me to adjust your weekly plan, suggest a project, or clarify your stream.",
        proposedActions,
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Career Agent request failed.";
      console.error("/api/career/agent error:", error);
      res.status(500).json({ error: message });
    }
  });

  // Vite middleware in development, static assets in production
  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);

    app.use("*", async (req, res, next) => {
      try {
        const url = req.originalUrl;
        if (url.startsWith("/api")) return next();
        const template = fs.readFileSync(
          path.resolve(__dirname, "index.html"),
          "utf-8"
        );
        const html = await vite.transformIndexHtml(url, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CareerOS server running at http://localhost:${PORT}`);
  });
}

startServer();
