import { useState, useEffect, useRef, useCallback } from "react";

// ─── Design Tokens (Atlassian) ───
const C = {
  blue: "#0052CC",
  blueHover: "#0065FF",
  blueDark: "#003884",
  bgPage: "#FAFBFC",
  bgSection: "#F4F5F7",
  text: "#172B4D",
  textSecondary: "#6B778C",
  border: "#DFE1E6",
  success: "#00875A",
  warning: "#FF991F",
  warningBg: "#FFF7E6",
  error: "#DE350B",
  errorBg: "#FFEBE6",
  errorBgSubtle: "#FFF5F5",
};

const TOOLS = [
  { name: "Slack", color: "#4A154B" },
  { name: "Google Drive", color: "#0F9D58" },
  { name: "Confluence", color: "#0052CC" },
  { name: "Jira", color: "#0052CC" },
  { name: "Microsoft Teams", color: "#6264A7" },
  { name: "SharePoint", color: "#038387" },
  { name: "Notion", color: "#191919" },
  { name: "Email", color: "#EA4335" },
  { name: "GitHub", color: "#24292E" },
  { name: "Figma", color: "#F24E1E" },
  { name: "Asana", color: "#F06A6A" },
  { name: "Linear", color: "#5E6AD2" },
];

const KNOWLEDGE_TYPES = [
  "Project decisions",
  "Meeting notes",
  "Status updates",
  "Specs & requirements",
  "Onboarding docs",
  "Customer feedback",
  "Roadmap & planning",
  "Code & technical docs",
  "Design files",
  "Tribal knowledge",
];

const TOOL_DEFAULTS = {
  Slack: ["Meeting notes", "Status updates", "Tribal knowledge"],
  "Google Drive": ["Specs & requirements", "Meeting notes", "Onboarding docs"],
  Confluence: ["Project decisions", "Specs & requirements", "Onboarding docs"],
  Jira: ["Status updates", "Specs & requirements", "Roadmap & planning"],
};

const TEAM_SIZES = ["2–5", "6–15", "16–50", "50+"];
const TEAM_MULTIPLIERS = { "2–5": 0.8, "6–15": 1.0, "16–50": 1.3, "50+": 1.6 };

// ─── Analysis Engine ───
function generateFindings(toolTags, teamSize, selectedTools) {
  const multiplier = TEAM_MULTIPLIERS[teamSize] || 1;

  // Build reverse map: knowledgeType → [tools]
  const typeToTools = {};
  KNOWLEDGE_TYPES.forEach((kt) => (typeToTools[kt] = []));
  Object.entries(toolTags).forEach(([tool, tags]) => {
    tags.forEach((tag) => {
      if (typeToTools[tag]) typeToTools[tag].push(tool);
    });
  });

  // Score
  let score = 75;
  const gaps = [];
  const highOverlaps = [];
  const modOverlaps = [];

  Object.entries(typeToTools).forEach(([kt, tools]) => {
    if (tools.length === 0) {
      gaps.push(kt);
      score -= 6 * multiplier;
    } else if (tools.length === 2) {
      modOverlaps.push({ type: kt, tools });
      score -= 3 * multiplier;
    } else if (tools.length >= 3) {
      highOverlaps.push({ type: kt, tools });
      score -= 8 * multiplier;
    }
  });

  score = Math.round(Math.min(72, Math.max(15, score)));

  // Generate findings
  const findings = [];

  highOverlaps.slice(0, 2).forEach((o) => {
    const toolList = o.tools.join(", ").replace(/, ([^,]*)$/, ", and $1");
    findings.push({
      type: "overlap",
      severity: "high",
      headline: `${o.type} lives in ${o.tools.length} places`,
      body: `Your team stores ${o.type.toLowerCase()} in ${toolList}. Someone looking for the latest version has to check ${o.tools.length} places — or worse, they check one and assume it's current.`,
      tools: o.tools,
      tag: o.type,
    });
  });

  gaps.slice(0, 2).forEach((g) => {
    let body;
    if (g === "Onboarding docs") {
      body = `Nobody selected a home for onboarding documentation. New team members are probably relying on asking around — which means institutional knowledge walks out the door when someone leaves.`;
    } else if (g === "Tribal knowledge") {
      body = `No tool is capturing tribal knowledge — the context, decisions, and reasoning that only exist in people's heads. This is the hardest knowledge to recover once someone leaves.`;
    } else {
      body = `${g} didn't get assigned to any of your ${selectedTools.length} tools. That usually means it lives in people's heads, in scattered messages, or nowhere at all.`;
    }
    findings.push({
      type: "gap",
      severity: "high",
      headline: `No home for ${g.toLowerCase()}`,
      body,
      tools: [],
      tag: g,
    });
  });

  // Disconnection checks
  const getToolFor = (kt) => typeToTools[kt]?.[0];
  const meetingTool = getToolFor("Meeting notes");
  const statusTool = getToolFor("Status updates");
  const specsTool = getToolFor("Specs & requirements");
  const codeTool = getToolFor("Code & technical docs");
  const feedbackTool = getToolFor("Customer feedback");
  const roadmapTool = getToolFor("Roadmap & planning");

  if (meetingTool && statusTool && meetingTool !== statusTool && findings.length < 4) {
    findings.push({
      type: "disconnection",
      severity: "medium",
      headline: "Meetings aren't connected to work",
      body: `Meeting notes live in ${meetingTool}, but status updates are tracked in ${statusTool}. The context from your meetings isn't flowing into where work gets managed.`,
      tools: [meetingTool, statusTool],
      tag: "Meeting notes → Status updates",
    });
  }
  if (specsTool && codeTool && specsTool !== codeTool && findings.length < 4) {
    findings.push({
      type: "disconnection",
      severity: "medium",
      headline: "Specs are disconnected from code",
      body: `Requirements live in ${specsTool} but technical docs are in ${codeTool}. Engineers context-switch between tools to connect what was decided with what was built.`,
      tools: [specsTool, codeTool],
      tag: "Specs → Code",
    });
  }
  if (feedbackTool && roadmapTool && feedbackTool !== roadmapTool && findings.length < 4) {
    findings.push({
      type: "disconnection",
      severity: "medium",
      headline: "Customer voice isn't reaching the roadmap",
      body: `Customer feedback lives in ${feedbackTool}, but roadmap planning happens in ${roadmapTool}. The signal from customers isn't naturally flowing into planning decisions.`,
      tools: [feedbackTool, roadmapTool],
      tag: "Feedback → Roadmap",
    });
  }

  modOverlaps.slice(0, 2).forEach((o) => {
    if (findings.length >= 4) return;
    findings.push({
      type: "overlap",
      severity: "medium",
      headline: `${o.type} is split across ${o.tools[0]} and ${o.tools[1]}`,
      body: `Your team tracks ${o.type.toLowerCase()} in both ${o.tools[0]} and ${o.tools[1]}. Which one is the source of truth? If no one knows for sure, both become unreliable.`,
      tools: o.tools,
      tag: o.type,
    });
  });

  // Summary
  const overlapCount = highOverlaps.length + modOverlaps.length;
  const summaryLabel = overlapCount > 0 ? "significant overlap" : "spread thin";
  const teamNote =
    teamSize === "2–5" || teamSize === "6–15"
      ? `Even a ${teamSize}-person team feels the friction of ${selectedTools.length} tools. The overhead of switching between them adds up fast.`
      : `Your team uses ${selectedTools.length} tools with knowledge spread across all of them. Teams this fragmented typically spend 2+ hours per day just searching for the right context.`;

  findings.push({
    type: "summary",
    severity: "info",
    headline: `${selectedTools.length} tools, ${summaryLabel}`,
    body: teamNote,
    tools: selectedTools,
    tag: "Summary",
  });

  return { score, findings: findings.slice(0, 5), gaps, highOverlaps, modOverlaps, typeToTools };
}

// ─── Shared Styles ───
const pageStyle = {
  fontFamily: "'Inter', -apple-system, sans-serif",
  color: C.text,
  background: C.bgPage,
  minHeight: "100vh",
};

const containerStyle = {
  maxWidth: 960,
  margin: "0 auto",
  padding: "0 24px",
};

const btnPrimary = {
  background: C.blue,
  color: "#fff",
  border: "none",
  borderRadius: 4,
  padding: "12px 24px",
  fontSize: 15,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "background 150ms",
};

const btnSecondary = {
  background: "#fff",
  color: C.blue,
  border: `1px solid ${C.blue}`,
  borderRadius: 4,
  padding: "12px 24px",
  fontSize: 15,
  fontWeight: 600,
  cursor: "pointer",
  fontFamily: "inherit",
  transition: "all 150ms",
};

const cardBase = {
  background: "#fff",
  border: `1px solid ${C.border}`,
  borderRadius: 8,
  padding: "16px 20px",
  boxShadow: "0 1px 1px rgba(9,30,66,0.25)",
  transition: "border-color 150ms, box-shadow 150ms",
};

// ─── Components ───

function BrandBar() {
  return (
    <div
      style={{
        height: 3,
        background: `linear-gradient(90deg, ${C.blue}, ${C.blueHover})`,
      }}
    />
  );
}

function Welcome({ onStart }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  return (
    <div
      style={{
        ...containerStyle,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "85vh",
        textAlign: "center",
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(12px)",
        transition: "opacity 500ms ease, transform 500ms ease",
      }}
    >
      <h1
        style={{
          fontSize: 36,
          fontWeight: 700,
          lineHeight: 1.2,
          maxWidth: 640,
          margin: "0 0 16px",
          letterSpacing: "-0.01em",
        }}
      >
        Your team's knowledge is scattered.
        <br />
        Let's see where it all lives.
      </h1>
      <p
        style={{
          fontSize: 17,
          color: C.textSecondary,
          maxWidth: 480,
          margin: "0 0 36px",
          lineHeight: 1.55,
        }}
      >
        No logins. No data access. Just a 60-second exercise that reveals what
        your team is missing.
      </p>
      <button
        style={{ ...btnPrimary, padding: "14px 36px", fontSize: 16 }}
        onClick={onStart}
        onMouseEnter={(e) => (e.target.style.background = C.blueHover)}
        onMouseLeave={(e) => (e.target.style.background = C.blue)}
      >
        Map My Team's Knowledge
      </button>
      <p style={{ fontSize: 13, color: C.textSecondary, marginTop: 16 }}>
        No account or data connection required.
      </p>
    </div>
  );
}

function ToolSelection({ selectedTools, onToggle, onNext }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  return (
    <div
      style={{
        ...containerStyle,
        paddingTop: 48,
        paddingBottom: 64,
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(12px)",
        transition: "opacity 400ms ease, transform 400ms ease",
      }}
    >
      <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8, textAlign: "center" }}>
        Which tools does your team use?
      </h2>
      <p style={{ color: C.textSecondary, textAlign: "center", marginBottom: 32 }}>
        Select everything your team touches. We'll ask what lives where next.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          gap: 12,
          maxWidth: 720,
          margin: "0 auto",
        }}
      >
        {TOOLS.map((tool) => {
          const selected = selectedTools.includes(tool.name);
          return (
            <div
              key={tool.name}
              onClick={() => onToggle(tool.name)}
              style={{
                ...cardBase,
                display: "flex",
                alignItems: "center",
                gap: 12,
                cursor: "pointer",
                borderColor: selected ? C.blue : C.border,
                borderWidth: selected ? 2 : 1,
                padding: selected ? "15px 19px" : "16px 20px",
                position: "relative",
                userSelect: "none",
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  background: tool.color,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 16,
                  flexShrink: 0,
                }}
              >
                {tool.name[0]}
              </div>
              <span style={{ fontWeight: 500, fontSize: 14 }}>{tool.name}</span>
              {selected && (
                <div
                  style={{
                    position: "absolute",
                    top: 8,
                    right: 8,
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    background: C.blue,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6l3 3 5-5" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div style={{ textAlign: "center", marginTop: 32 }}>
        {selectedTools.length < 2 && (
          <p style={{ color: C.textSecondary, fontSize: 14, marginBottom: 16 }}>
            Select at least 2 tools to map your team's knowledge.
          </p>
        )}
        {selectedTools.length >= 2 && (
          <p style={{ color: C.textSecondary, fontSize: 14, marginBottom: 16 }}>
            {selectedTools.length} tools selected
          </p>
        )}
        <button
          style={{
            ...btnPrimary,
            opacity: selectedTools.length >= 2 ? 1 : 0.4,
            pointerEvents: selectedTools.length >= 2 ? "auto" : "none",
          }}
          onClick={onNext}
          onMouseEnter={(e) => selectedTools.length >= 2 && (e.target.style.background = C.blueHover)}
          onMouseLeave={(e) => (e.target.style.background = C.blue)}
        >
          Next: Tell us what lives where →
        </button>
      </div>
    </div>
  );
}

function KnowledgeTagging({ selectedTools, toolTags, onUpdateTags, onNext }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const tool = selectedTools[currentIndex];
  const toolColor = TOOLS.find((t) => t.name === tool)?.color || C.blue;
  const currentTags = toolTags[tool] || [];
  const hasDefaults = TOOL_DEFAULTS[tool];

  const toggleTag = (tag) => {
    const newTags = currentTags.includes(tag)
      ? currentTags.filter((t) => t !== tag)
      : [...currentTags, tag];
    onUpdateTags(tool, newTags);
  };

  const applyDefaults = () => {
    if (hasDefaults) onUpdateTags(tool, [...new Set([...currentTags, ...hasDefaults])]);
  };

  const advance = () => {
    setVisible(false);
    setTimeout(() => {
      if (currentIndex < selectedTools.length - 1) {
        setCurrentIndex(currentIndex + 1);
      } else {
        onNext();
      }
      setVisible(true);
    }, 200);
  };

  return (
    <div
      style={{
        ...containerStyle,
        paddingTop: 48,
        paddingBottom: 64,
        maxWidth: 640,
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(8px)",
        transition: "opacity 200ms ease, transform 200ms ease",
      }}
    >
      {/* Progress bar */}
      <div style={{ marginBottom: 40 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
          <span style={{ fontSize: 13, color: C.textSecondary, fontWeight: 500 }}>
            Tool {currentIndex + 1} of {selectedTools.length}
          </span>
          <span style={{ fontSize: 13, color: C.textSecondary }}>
            {currentTags.length} types tagged
          </span>
        </div>
        <div style={{ height: 4, background: C.border, borderRadius: 2 }}>
          <div
            style={{
              height: 4,
              background: C.blue,
              borderRadius: 2,
              width: `${((currentIndex + 1) / selectedTools.length) * 100}%`,
              transition: "width 300ms ease",
            }}
          />
        </div>
      </div>

      {/* Tool header */}
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div
          style={{
            width: 56,
            height: 56,
            borderRadius: 14,
            background: toolColor,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            fontWeight: 700,
            fontSize: 24,
            marginBottom: 16,
          }}
        >
          {tool[0]}
        </div>
        <h2 style={{ fontSize: 24, fontWeight: 700, margin: "0 0 4px" }}>
          What kind of information lives in {tool}?
        </h2>
        {hasDefaults && (
          <button
            onClick={applyDefaults}
            style={{
              background: "none",
              border: "none",
              color: C.blue,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: "inherit",
              marginTop: 4,
            }}
          >
            Apply common defaults
          </button>
        )}
      </div>

      {/* Tags */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          justifyContent: "center",
          marginBottom: 40,
        }}
      >
        {KNOWLEDGE_TYPES.map((kt) => {
          const selected = currentTags.includes(kt);
          return (
            <button
              key={kt}
              onClick={() => toggleTag(kt)}
              style={{
                background: selected ? C.blue : "#fff",
                color: selected ? "#fff" : C.text,
                border: `1px solid ${selected ? C.blue : C.border}`,
                borderRadius: 20,
                padding: "8px 18px",
                fontSize: 14,
                fontWeight: 500,
                cursor: "pointer",
                fontFamily: "inherit",
                transition: "all 150ms ease",
                transform: selected ? "scale(1)" : "scale(1)",
              }}
            >
              {kt}
            </button>
          );
        })}
      </div>

      <div style={{ textAlign: "center" }}>
        <button
          style={btnPrimary}
          onClick={advance}
          onMouseEnter={(e) => (e.target.style.background = C.blueHover)}
          onMouseLeave={(e) => (e.target.style.background = C.blue)}
        >
          {currentIndex < selectedTools.length - 1 ? "Next →" : "Next: One quick question →"}
        </button>
      </div>
    </div>
  );
}

function TeamSizeStep({ teamSize, onSelect, onNext }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  return (
    <div
      style={{
        ...containerStyle,
        paddingTop: 48,
        paddingBottom: 64,
        maxWidth: 560,
        textAlign: "center",
        opacity: visible ? 1 : 0,
        transition: "opacity 400ms ease",
      }}
    >
      <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 32 }}>How big is your team?</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 36 }}>
        {TEAM_SIZES.map((size) => (
          <div
            key={size}
            onClick={() => onSelect(size)}
            style={{
              ...cardBase,
              cursor: "pointer",
              textAlign: "center",
              padding: "20px 16px",
              borderColor: teamSize === size ? C.blue : C.border,
              borderWidth: teamSize === size ? 2 : 1,
              fontWeight: 600,
              fontSize: 18,
            }}
          >
            {size}
            <div style={{ fontSize: 13, fontWeight: 400, color: C.textSecondary, marginTop: 2 }}>
              people
            </div>
          </div>
        ))}
      </div>
      <button
        style={{
          ...btnPrimary,
          opacity: teamSize ? 1 : 0.4,
          pointerEvents: teamSize ? "auto" : "none",
        }}
        onClick={onNext}
        onMouseEnter={(e) => teamSize && (e.target.style.background = C.blueHover)}
        onMouseLeave={(e) => (e.target.style.background = C.blue)}
      >
        See My Knowledge Map →
      </button>
    </div>
  );
}

function Loading({ onDone }) {
  const [msgIndex, setMsgIndex] = useState(0);
  const msgs = [
    "Mapping your knowledge landscape…",
    "Finding overlaps…",
    "Detecting gaps…",
    "Calculating fragmentation…",
  ];

  useEffect(() => {
    const interval = setInterval(() => setMsgIndex((i) => (i + 1) % msgs.length), 800);
    const timeout = setTimeout(onDone, 3500);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, []);

  return (
    <div
      style={{
        ...containerStyle,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "70vh",
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          border: `3px solid ${C.border}`,
          borderTopColor: C.blue,
          borderRadius: "50%",
          animation: "spin 1s linear infinite",
          marginBottom: 24,
        }}
      />
      <p style={{ fontSize: 16, color: C.textSecondary, fontWeight: 500 }}>{msgs[msgIndex]}</p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// ─── The Results Page (this is the one that matters) ───

function ScoreRing({ score }) {
  const [animatedScore, setAnimatedScore] = useState(0);
  const [strokeProgress, setStrokeProgress] = useState(0);

  useEffect(() => {
    let start = null;
    const duration = 1500;
    const animate = (ts) => {
      if (!start) start = ts;
      const progress = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(eased * score));
      setStrokeProgress(eased * (score / 100));
      if (progress < 1) requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }, [score]);

  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  const strokeColor = score <= 30 ? C.error : score <= 50 ? C.warning : C.warning;
  const label = score <= 30 ? "Highly Fragmented" : score <= 50 ? "Significant Gaps" : "Room to Improve";
  const labelColor = score <= 30 ? C.error : C.warning;

  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ position: "relative", display: "inline-block" }}>
        <svg width="180" height="180" viewBox="0 0 180 180">
          <circle cx="90" cy="90" r={radius} fill="none" stroke={C.border} strokeWidth="8" />
          <circle
            cx="90"
            cy="90"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - strokeProgress)}
            transform="rotate(-90 90 90)"
            style={{ transition: "stroke 300ms" }}
          />
        </svg>
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1, color: C.text }}>
            {animatedScore}
          </div>
          <div style={{ fontSize: 14, color: C.textSecondary, marginTop: 2 }}>/100</div>
        </div>
      </div>
      <div
        style={{
          marginTop: 12,
          fontSize: 15,
          fontWeight: 700,
          color: labelColor,
          letterSpacing: "0.02em",
        }}
      >
        {label}
      </div>
    </div>
  );
}

function GapBanner({ gaps }) {
  if (gaps.length === 0) return null;

  return (
    <div
      style={{
        background: C.errorBgSubtle,
        border: `2px solid ${C.error}`,
        borderRadius: 12,
        padding: "24px 28px",
        marginBottom: 32,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            background: C.error,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M9 4v5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            <circle cx="9" cy="12.5" r="1" fill="#fff" />
          </svg>
        </div>
        <div style={{ fontSize: 18, fontWeight: 700, color: C.error }}>
          {gaps.length} knowledge {gaps.length === 1 ? "type has" : "types have"} no home
        </div>
      </div>
      <p style={{ fontSize: 14, color: C.text, lineHeight: 1.5, margin: "0 0 16px" }}>
        These types of information aren't assigned to any tool. They're living in people's heads,
        lost in message threads, or simply not being captured.
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {gaps.map((g) => (
          <span
            key={g}
            style={{
              background: C.errorBg,
              color: C.error,
              border: `1px solid ${C.error}`,
              borderRadius: 20,
              padding: "6px 16px",
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            ✕ {g}
          </span>
        ))}
      </div>
    </div>
  );
}

function OverlapMatrix({ typeToTools, selectedTools }) {
  // Find knowledge types with 2+ tools
  const overlapping = Object.entries(typeToTools)
    .filter(([, tools]) => tools.length >= 2)
    .sort((a, b) => b[1].length - a[1].length);

  if (overlapping.length === 0) return null;

  return (
    <div style={{ marginBottom: 32 }}>
      <h3 style={{ fontSize: 16, fontWeight: 700, marginBottom: 16 }}>
        Where knowledge overlaps
      </h3>
      <div
        style={{
          overflowX: "auto",
          border: `1px solid ${C.border}`,
          borderRadius: 8,
        }}
      >
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 13,
            minWidth: 500,
          }}
        >
          <thead>
            <tr style={{ background: C.bgSection }}>
              <th
                style={{
                  textAlign: "left",
                  padding: "10px 14px",
                  borderBottom: `1px solid ${C.border}`,
                  fontWeight: 600,
                  color: C.textSecondary,
                }}
              >
                Knowledge type
              </th>
              {selectedTools.map((t) => (
                <th
                  key={t}
                  style={{
                    textAlign: "center",
                    padding: "10px 8px",
                    borderBottom: `1px solid ${C.border}`,
                    fontWeight: 600,
                    color: C.textSecondary,
                    fontSize: 12,
                    minWidth: 64,
                  }}
                >
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {overlapping.map(([kt, tools], i) => {
              const isHigh = tools.length >= 3;
              return (
                <tr
                  key={kt}
                  style={{
                    background: isHigh ? C.warningBg : i % 2 === 0 ? "#fff" : C.bgPage,
                  }}
                >
                  <td
                    style={{
                      padding: "10px 14px",
                      borderBottom: `1px solid ${C.border}`,
                      fontWeight: 600,
                      color: isHigh ? "#7A4D00" : C.text,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    {isHigh && (
                      <span
                        style={{
                          background: C.warning,
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: 700,
                          padding: "2px 6px",
                          borderRadius: 3,
                          flexShrink: 0,
                        }}
                      >
                        {tools.length}×
                      </span>
                    )}
                    {kt}
                  </td>
                  {selectedTools.map((t) => (
                    <td
                      key={t}
                      style={{
                        textAlign: "center",
                        padding: "10px 8px",
                        borderBottom: `1px solid ${C.border}`,
                      }}
                    >
                      {tools.includes(t) ? (
                        <div
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: "50%",
                            background: isHigh ? C.warning : C.blue,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                            <path
                              d="M2 6l3 3 5-5"
                              stroke="#fff"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      ) : (
                        <span style={{ color: C.border }}>—</span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: C.textSecondary, marginTop: 8 }}>
        <span style={{ color: C.warning, fontWeight: 700 }}>●</span> Orange = same knowledge in 3+ tools
        (high duplication risk)
      </p>
    </div>
  );
}

function FindingCard({ finding, index }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 150 + index * 120);
    return () => clearTimeout(t);
  }, []);

  const borderColor =
    finding.severity === "high"
      ? C.error
      : finding.severity === "medium"
        ? C.warning
        : C.blue;
  const badgeColor = borderColor;
  const badgeLabel = finding.severity === "high" ? "HIGH" : finding.severity === "medium" ? "MEDIUM" : "INFO";

  return (
    <div
      style={{
        ...cardBase,
        borderLeft: `4px solid ${borderColor}`,
        marginBottom: 12,
        opacity: visible ? 1 : 0,
        transform: visible ? "translateY(0)" : "translateY(12px)",
        transition: "opacity 350ms ease, transform 350ms ease",
        position: "relative",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 12,
          right: 12,
          background: badgeColor,
          color: "#fff",
          fontSize: 10,
          fontWeight: 700,
          padding: "3px 8px",
          borderRadius: 3,
          letterSpacing: "0.04em",
        }}
      >
        {badgeLabel}
      </span>
      <h4 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 8px", paddingRight: 64 }}>
        {finding.headline}
      </h4>
      <p style={{ fontSize: 14, lineHeight: 1.55, color: C.text, margin: "0 0 12px" }}>
        {finding.body}
      </p>
      {finding.tools && finding.tools.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {finding.tools.map((t) => (
            <span
              key={t}
              style={{
                background: C.bgSection,
                color: C.textSecondary,
                fontSize: 12,
                fontWeight: 500,
                padding: "3px 10px",
                borderRadius: 12,
              }}
            >
              {t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Results({ toolTags, teamSize, selectedTools }) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(null);
  const data = generateFindings(toolTags, teamSize, selectedTools);

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
  }, []);

  const handleCopy = (type) => {
    let text = "";
    if (type === "share" || type === "findings") {
      const label = data.score <= 30 ? "Highly Fragmented" : data.score <= 50 ? "Significant Gaps" : "Room to Improve";
      text = `🗺 Team Knowledge Map Results\n`;
      text += `Knowledge Health Score: ${data.score}/100 (${label})\n`;
      text += `Tools: ${selectedTools.join(", ")}\n\n`;
      text += `Key Findings:\n`;
      data.findings.forEach((f) => {
        text += `• ${f.headline}: ${f.body.split(".")[0]}.\n`;
      });
      if (data.gaps.length > 0) {
        text += `\n⚠ No home for: ${data.gaps.join(", ")}\n`;
      }
      text += `\nMap your team's knowledge → Built by Rovo`;
    }
    navigator.clipboard.writeText(text).then(() => {
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    });
  };

  return (
    <div
      style={{
        opacity: visible ? 1 : 0,
        transition: "opacity 600ms ease",
      }}
    >
      {/* Score hero */}
      <div
        style={{
          background: "#fff",
          borderBottom: `1px solid ${C.border}`,
          padding: "48px 24px 40px",
          textAlign: "center",
        }}
      >
        <div style={containerStyle}>
          <p
            style={{
              fontSize: 13,
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: C.textSecondary,
              marginBottom: 20,
            }}
          >
            Knowledge Health Score
          </p>
          <ScoreRing score={data.score} />
          <p style={{ fontSize: 14, color: C.textSecondary, marginTop: 16 }}>
            Based on {selectedTools.length} tools and a {teamSize}-person team
          </p>
        </div>
      </div>

      <div style={{ ...containerStyle, paddingTop: 40, paddingBottom: 64 }}>
        {/* GAP BANNER — the pain moment */}
        <GapBanner gaps={data.gaps} />

        {/* Overlap Matrix */}
        <OverlapMatrix typeToTools={data.typeToTools} selectedTools={selectedTools} />

        {/* Findings */}
        <h3 style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>What we found</h3>
        {data.findings.map((f, i) => (
          <FindingCard key={i} finding={f} index={i} />
        ))}

        {/* CTA */}
        <div
          style={{
            background: C.bgSection,
            borderRadius: 12,
            padding: "32px 28px",
            marginTop: 40,
            textAlign: "center",
          }}
        >
          <h3 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 12px" }}>
            You just mapped the shape of the problem — without connecting a thing.
          </h3>
          <p
            style={{
              fontSize: 15,
              color: C.textSecondary,
              lineHeight: 1.55,
              maxWidth: 560,
              margin: "0 auto 24px",
            }}
          >
            Now imagine what happens when you actually look inside. Rovo scans your connected tools
            for the specifics: stale docs no one's touched in months, duplicate files masquerading as
            the source of truth, decisions buried in threads no one will ever scroll back to.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <a
              href="https://www.atlassian.com/software/rovo"
              target="_blank"
              rel="noopener noreferrer"
              style={{ ...btnPrimary, textDecoration: "none", display: "inline-block" }}
            >
              Connect a Source & See What's Hiding →
            </a>
            <a
              href="https://www.atlassian.com/software/rovo"
              target="_blank"
              rel="noopener noreferrer"
              style={{ ...btnSecondary, textDecoration: "none", display: "inline-block" }}
            >
              See how Rovo works →
            </a>
          </div>
        </div>

        {/* Share row */}
        <div
          style={{
            display: "flex",
            gap: 12,
            justifyContent: "center",
            marginTop: 32,
            flexWrap: "wrap",
          }}
        >
          <button
            style={btnSecondary}
            onClick={() => handleCopy("share")}
          >
            {copied === "share" ? "✓ Copied!" : "Share Results"}
          </button>
          <button
            style={btnSecondary}
            onClick={() => handleCopy("findings")}
          >
            {copied === "findings" ? "✓ Copied!" : "Copy Findings"}
          </button>
        </div>

        <p
          style={{
            textAlign: "center",
            fontSize: 13,
            color: C.textSecondary,
            marginTop: 40,
          }}
        >
          Built by Rovo — the AI teammate that connects your entire workspace.
        </p>
      </div>
    </div>
  );
}

// ─── App ───

export default function App() {
  const [step, setStep] = useState(1);
  const [selectedTools, setSelectedTools] = useState([]);
  const [toolTags, setToolTags] = useState({});
  const [teamSize, setTeamSize] = useState(null);

  const toggleTool = (name) => {
    setSelectedTools((prev) =>
      prev.includes(name) ? prev.filter((t) => t !== name) : [...prev, name]
    );
  };

  const updateTags = (tool, tags) => {
    setToolTags((prev) => ({ ...prev, [tool]: tags }));
  };

  return (
    <div style={pageStyle}>
      <BrandBar />

      {step === 1 && <Welcome onStart={() => setStep(2)} />}
      {step === 2 && (
        <ToolSelection
          selectedTools={selectedTools}
          onToggle={toggleTool}
          onNext={() => setStep(3)}
        />
      )}
      {step === 3 && (
        <KnowledgeTagging
          selectedTools={selectedTools}
          toolTags={toolTags}
          onUpdateTags={updateTags}
          onNext={() => setStep(4)}
        />
      )}
      {step === 4 && (
        <TeamSizeStep
          teamSize={teamSize}
          onSelect={setTeamSize}
          onNext={() => setStep(5)}
        />
      )}
      {step === 5 && <Loading onDone={() => setStep(6)} />}
      {step === 6 && (
        <Results toolTags={toolTags} teamSize={teamSize} selectedTools={selectedTools} />
      )}
    </div>
  );
}
