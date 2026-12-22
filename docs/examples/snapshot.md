# Example snapshot fixture

Saved prompt snapshot fixture for previewing the
[example prompt spec](programmatic-prompt.md) offline. Its `agentDir` points at
`docs/examples`, where the example spec lives.

```json
{
  "basePrompt": "You are a coding assistant.\n\n<tools>\n- read: Read a file.\n- bash: Run a command.\n</tools>\n\n<rules>\n- Use read for files.\n- Be concise.\n</rules>\n\n<docs>\nPi documentation is long and verbose.\n</docs>\n\n<addendum>\nKeep changes focused.\n</addendum>\n\n<available_skills>\n<skill name=\"old\" description=\"stale description\"/>\n</available_skills>",
  "agentDir": "./docs/examples",
  "options": {
    "selectedTools": ["read", "bash"],
    "hiddenTools": [],
    "toolSnippets": {
      "read": "Read a file.",
      "bash": "Run a command."
    },
    "toolGuidelines": {
      "read": ["Use read for files."],
      "bash": ["Use bash for shell work."]
    },
    "promptGuidelines": ["Be concise."],
    "appendSystemPrompt": "Keep changes focused.",
    "sections": {},
    "cwd": "/example/project",
    "contextFiles": [],
    "skills": [
      {
        "name": "review",
        "description": "Review a pull request.",
        "filePath": "/example/skills/review/SKILL.md",
        "baseDir": "/example/skills/review",
        "sourceInfo": {
          "path": "/example/skills/review/SKILL.md",
          "source": "user",
          "scope": "user",
          "origin": "top-level"
        },
        "disableModelInvocation": false
      }
    ]
  }
}
```
