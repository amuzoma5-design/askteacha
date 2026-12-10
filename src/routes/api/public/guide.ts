import { createFileRoute } from "@tanstack/react-router";
import { studentDossier, type LearnerPayload } from "@/lib/tutor-prompt";
import { callTutorTool, type TutorToolDefinition } from "@/lib/tutor-ai.server";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

const tool: TutorToolDefinition = {
  type: "function",
  function: {
    name: "deliver_guidance",
    description: "Give this specific student a personal study plan for today.",
    parameters: {
      type: "object",
      properties: {
        greeting: {
          type: "string",
          description:
            "One warm sentence addressing the student by first name, referencing something real from their file.",
        },
        focusToday: {
          type: "string",
          description: "The single topic they should focus on today, with a one-line reason.",
        },
        steps: {
          type: "array",
          items: { type: "string" },
          description: "3-4 short concrete actions for today's study session.",
        },
        suggestedQuestions: {
          type: "array",
          items: { type: "string" },
          description:
            "3 questions this student should ask AskTeacha next, targeted at their weak areas and exam.",
        },
        careerTip: {
          type: "string",
          description:
            "One sentence linking today's work to their career/course goal and target score.",
        },
      },
      required: ["greeting", "focusToday", "steps", "suggestedQuestions", "careerTip"],
      additionalProperties: false,
    },
  },
};

export const Route = createFileRoute("/api/public/guide")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS_HEADERS }),
      POST: async ({ request }) => {
        let learner: LearnerPayload = {};
        try {
          const body = (await request.json()) as { learner?: LearnerPayload };
          learner = body.learner ?? {};
        } catch {
          return json({ error: "Invalid JSON" }, 400);
        }

        const system = `You are AskTeacha, the personal Nigerian secondary school tutor of this student. You already know them.

${studentDossier(learner)}

Give them a short, practical plan for today. Be specific to THIS student — their weak subjects, saved mistakes, exam timeline and career goal. No generic advice.
You MUST respond by calling the tool 'deliver_guidance'. Do not write text outside the tool call.`;

        const result = await callTutorTool({
          system,
          user: "What should I focus on today?",
          tool,
          logLabel: "guide error",
        });
        if (result.ok) return json(result.data);
        return json({ error: result.error }, result.status);
      },
    },
  },
});
