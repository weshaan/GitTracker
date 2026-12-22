export const PLAYBOOK_TITLE = "The Open Source Contributor Playbook"
export const PLAYBOOK_ORG = "Tensor School of CS & AI"
export const PLAYBOOK_CONTRIBUTING_URL =
  "https://github.com/AlgoUniversity-Elevate/AlgoQuest/blob/main/CONTRIBUTING.md"

export type PlaybookTable = {
  headers: string[]
  rows: string[][]
}

export type PlaybookBlock =
  | { type: "p"; text: string }
  | { type: "lead"; text: string }
  | { type: "h3"; id?: string; text: string }
  | { type: "h4"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "example"; label?: string; paragraphs: string[] }
  | { type: "callout"; title?: string; text: string }
  | { type: "table"; table: PlaybookTable }
  | { type: "link"; href: string; text: string }
  | { type: "checklist" }

export type PlaybookSection = {
  id: string
  number: string
  title: string
  blocks: PlaybookBlock[]
}

export const PLAYBOOK_CHECKLIST_GROUPS = [
  {
    title: "Before starting",
    items: [
      "Read README and CONTRIBUTING.md",
      "Understand the issue and expected behaviour",
      "Check whether someone is already working on it",
      "Review related code and previous PRs",
      "Discuss ambiguous or significant changes first",
    ],
  },
  {
    title: "While implementing",
    items: [
      "Create a separate branch",
      "Keep the change focused",
      "Follow existing project conventions",
      "Write or update relevant tests",
      "Communicate blockers and progress",
    ],
  },
  {
    title: "Before opening a PR",
    items: [
      "Run relevant tests and checks",
      "Review the entire Git diff",
      "Remove debugging code and accidental changes",
      "Write a meaningful PR title and description",
      "Link the related issue",
      "Add screenshots or evidence where relevant",
    ],
  },
  {
    title: "After opening a PR",
    items: [
      "Monitor CI and respond to feedback",
      "Explain decisions respectfully",
      "Push requested changes to the same PR",
      "Resolve conversations appropriately",
      "Follow up politely if review is delayed",
      "Thank reviewers and communicate the outcome",
    ],
  },
] as const

export const PLAYBOOK_CHECKLIST_ITEMS = PLAYBOOK_CHECKLIST_GROUPS.flatMap(
  (group) => group.items,
)

export const PLAYBOOK_SECTIONS: PlaybookSection[] = [
  {
    id: "fundamental-problem",
    number: "1",
    title: "The fundamental problem",
    blocks: [
      {
        type: "p",
        text: "A lot of people assume contributing to open source is primarily about writing code:",
      },
      {
        type: "ol",
        items: [
          "Find a repository.",
          "Find an issue.",
          "Write some code.",
          "Open a PR.",
          "Get it merged.",
        ],
      },
      { type: "p", text: "But that's only the technical part." },
      { type: "p", text: "Successful contributors also need to understand:" },
      {
        type: "ul",
        items: [
          "How open-source communities operate.",
          "How to approach maintainers without being intrusive.",
          "How to ask useful technical questions.",
          "How to identify work that actually needs doing.",
          "How to communicate progress and blockers.",
          "How to present and defend their work.",
          "How to participate in meetings and discussions.",
          "How to receive criticism without becoming defensive.",
          "How to build trust over time.",
        ],
      },
      {
        type: "callout",
        title: "The central principle",
        text: "Open source is collaborative engineering, not a coding competition. Your ability to communicate, understand context, respect other people's time, and reliably deliver work is just as important as your coding ability.",
      },
      {
        type: "p",
        text: "This report treats contributing as an end-to-end process, from discovering a community to becoming someone maintainers can trust with significant responsibilities.",
      },
    ],
  },
  {
    id: "communication-channels",
    number: "2",
    title: "Understand the different communication channels",
    blocks: [
      {
        type: "p",
        text: "One of the first things a newcomer should learn is that different conversations belong in different places.",
      },
      {
        type: "table",
        table: {
          headers: ["Channel", "What it is for", "Example"],
          rows: [
            [
              "GitHub Issues",
              "Bugs, tasks, implementation questions",
              '"The API returns 500 when..."',
            ],
            [
              "Pull Requests",
              "Reviewing proposed code changes",
              '"Here\'s how I fixed issue #42."',
            ],
            [
              "GitHub Discussions",
              "Open-ended ideas and questions",
              '"Should we support another database?"',
            ],
            [
              "Slack / Discord",
              "Community interaction and quick clarification",
              '"I\'m stuck setting up the backend."',
            ],
            [
              "Mailing lists",
              "Formal, longer-running project discussions",
              "Architecture proposals",
            ],
            [
              "Community meetings",
              "Roadmaps, decisions, demonstrations",
              "Presenting completed work",
            ],
            [
              "Documentation",
              "Permanent instructions and decisions",
              "Setup guides, contribution rules",
            ],
          ],
        },
      },
      {
        type: "p",
        text: "GitHub itself distinguishes issues, pull requests, and discussions by their purpose. Don't use a PR to start a broad feature-design debate when a discussion or issue would be more appropriate.",
      },
      { type: "h3", text: "The golden rule: public before private" },
      {
        type: "ul",
        items: [
          "Prefer public issues, discussions, and community channels.",
          "Don't randomly DM maintainers.",
          "Don't email maintainers just because they haven't reviewed your PR.",
          "Don't tag five maintainers to get attention.",
          "Don't repeatedly ask when something will be merged.",
        ],
      },
    ],
  },
  {
    id: "approach-maintainer",
    number: "3",
    title: "How to approach a maintainer",
    blocks: [
      {
        type: "p",
        text: "This is probably the most important social skill for a new contributor.",
      },
      {
        type: "p",
        text: "A maintainer is not your personal tutor, interviewer, or project manager. They are someone responsible for keeping a project healthy, reviewing contributions, making technical decisions, and often doing all of this alongside a full-time job.",
      },
      {
        type: "p",
        text: "The objective is not to impress them with a long introduction. It is to make it easy for them to understand what you want and how they can help.",
      },
      { type: "h3", text: "Step 1: Do your homework first" },
      { type: "p", text: "Before contacting anyone:" },
      {
        type: "ol",
        items: [
          "Read the README.",
          "Read CONTRIBUTING.md.",
          "Look at the project's architecture.",
          "Read recent merged PRs.",
          "Check existing issues.",
          "Find the official communication channel.",
          "Understand what the project actually does.",
        ],
      },
      {
        type: "p",
        text: "Don't ask a maintainer where to find something that's already clearly documented.",
      },
      { type: "h3", text: "Step 2: Introduce yourself with context" },
      { type: "p", text: "A good introduction contains three things:" },
      {
        type: "ul",
        items: [
          "Who you are, in one sentence.",
          "What part of the project interests you.",
          "What you have already explored or want to work on.",
        ],
      },
      {
        type: "example",
        label: "Example",
        paragraphs: [
          "Hi everyone!",
          "I'm new to the community and have been exploring the project, particularly the backend and API components.",
          "I've gone through the contribution guidelines and set up the project locally. I'd love to start contributing and gradually understand the codebase better.",
          "Is there an area where new contributors could be particularly helpful?",
          "Looking forward to learning and contributing!",
        ],
      },
      { type: "p", text: "Notice what this does NOT contain:" },
      {
        type: "ul",
        items: [
          "A long biography.",
          "A list of every programming language you know.",
          "A request for mentorship immediately.",
          "A demand for an assigned task.",
          "A request for someone to explain the entire codebase.",
        ],
      },
      { type: "h3", text: "Step 3: Ask specific questions" },
      { type: "p", text: "Compare these examples:" },
      {
        type: "example",
        label: "Poor question",
        paragraphs: ['"I don\'t understand the project. Can someone guide me?"'],
      },
      {
        type: "example",
        label: "Better question",
        paragraphs: [
          '"I\'ve traced the authentication flow from views.py to the JWT service. I\'m unsure why token refresh is handled separately from login. Is this separation intentional?"',
        ],
      },
      {
        type: "example",
        label: "Even better",
        paragraphs: [
          '"I traced the authentication flow and noticed that login and token refresh use separate serializers. I checked the existing tests and couldn\'t find the reasoning behind this separation. Is there an architectural constraint I should understand before modifying this area?"',
        ],
      },
      { type: "p", text: "A useful question communicates:" },
      {
        type: "ol",
        items: [
          "What you are trying to accomplish.",
          "What you have already tried.",
          "What you observed.",
          "Exactly where you are stuck.",
        ],
      },
      {
        type: "p",
        text: "This reduces the amount of work required from the person answering.",
      },
      { type: "h3", text: "Step 4: Don't ask for a mentor immediately" },
      {
        type: "p",
        text: "A common beginner mistake is joining a community and immediately asking:",
      },
      { type: "quote", text: '"Can someone become my mentor?"' },
      {
        type: "p",
        text: "Mentorship is a relationship, not a service you are automatically entitled to.",
      },
    ],
  },
  {
    id: "finding-issues",
    number: "4",
    title: "Finding the right issues to work on",
    blocks: [
      {
        type: "p",
        text: "Finding an issue is easy. Finding an issue that is genuinely suitable, understood, and useful is harder.",
      },
      { type: "h3", text: "Where to look" },
      {
        type: "table",
        table: {
          headers: ["Place", "What to search for"],
          rows: [
            ["GitHub Issues", "good first issue, help wanted"],
            ["GitHub Discussions", "Unresolved proposals and community needs"],
            ["Recent PRs", "Repeated problems or missing follow-up work"],
            [
              "Documentation",
              "Missing explanations, broken links, outdated instructions",
            ],
            ["Tests", "Missing edge cases or untested functionality"],
            ["Community meetings", "Tasks mentioned but not yet tracked"],
            ["Roadmap", "Planned features that need implementation"],
          ],
        },
      },
      {
        type: "p",
        text: "The CNCF contributor guide specifically recommends combining issue labels with manual exploration, meeting participation, discussions, and asking maintainers what would be useful.",
      },
      { type: "h3", text: "The five categories of beginner-friendly contributions" },
      { type: "h4", text: "1. Documentation" },
      {
        type: "p",
        text: "Fix unclear instructions, missing setup steps, broken links, incorrect examples.",
      },
      { type: "p", text: "Difficulty: Very low–medium" },
      { type: "h4", text: "2. Tests" },
      {
        type: "p",
        text: "Add missing test cases, reproduce bugs, test edge cases.",
      },
      { type: "p", text: "Difficulty: Low–medium" },
      { type: "h4", text: "3. Small bug fixes" },
      {
        type: "p",
        text: "Fix validation errors, incorrect responses, UI inconsistencies, and edge cases.",
      },
      { type: "p", text: "Difficulty: Low–medium" },
      { type: "h4", text: "4. Small features" },
      {
        type: "p",
        text: "Add a minor API parameter, improve an existing component, or implement a contained enhancement.",
      },
      { type: "p", text: "Difficulty: Medium" },
      { type: "h4", text: "5. Refactoring and architecture" },
      {
        type: "p",
        text: "Improve internal structure, reduce duplication, or improve performance.",
      },
      { type: "p", text: "Difficulty: Medium–high" },
      { type: "h3", text: "A critical rule: don't blindly pick an issue" },
      { type: "p", text: "Before starting, check:" },
      {
        type: "ul",
        items: [
          "Is the issue still relevant?",
          "Is someone already working on it?",
          "Has a PR already solved it?",
          "Is the expected behaviour clear?",
          "Does the project want a discussion before implementation?",
        ],
      },
      {
        type: "p",
        text: "A good first issue label is a helpful signal, not a guarantee that an issue is still available or easy. Important: Don't claim ten issues simultaneously. Take ownership of a manageable amount of work, communicate realistic timelines, and release an issue if you cannot finish it.",
      },
    ],
  },
  {
    id: "good-issue",
    number: "5",
    title: "How to create a good issue",
    blocks: [
      {
        type: "p",
        text: "An issue is not simply a message saying something is broken. It is a structured description of a problem that helps maintainers understand, reproduce, prioritize, and eventually resolve it.",
      },
      { type: "h3", text: "Bug report structure" },
      { type: "p", text: "A good bug report should include:" },
      {
        type: "table",
        table: {
          headers: ["Section", "What to include"],
          rows: [
            ["Title", "Clear description of the problem"],
            ["Environment", "OS, versions, relevant configuration"],
            ["Expected behaviour", "What should happen"],
            ["Actual behaviour", "What actually happens"],
            ["Steps to reproduce", "Exact steps to trigger it"],
            ["Evidence", "Logs, screenshots, error messages"],
            ["Possible cause", "Optional, if you have investigated"],
          ],
        },
      },
      {
        type: "example",
        label: "Example of a bad issue",
        paragraphs: ['"Login is not working. Please fix."'],
      },
      { type: "h3", text: "Example of a good issue" },
      {
        type: "lead",
        text: "Bug: Login endpoint returns 500 for invalid email formats",
      },
      { type: "h4", text: "Description" },
      {
        type: "p",
        text: "The login endpoint returns an internal server error when a user submits an incorrectly formatted email address.",
      },
      { type: "h4", text: "Steps to reproduce" },
      {
        type: "ol",
        items: [
          "Start the backend server.",
          "Send a POST request to /api/v1/auth/login/.",
          "Use an invalid email address such as user@.",
          "Observe the response.",
        ],
      },
      { type: "h4", text: "Expected behaviour" },
      {
        type: "p",
        text: "The API should return HTTP 400 with a meaningful validation error.",
      },
      { type: "h4", text: "Actual behaviour" },
      { type: "p", text: "The API returns HTTP 500." },
      { type: "h4", text: "Environment" },
      {
        type: "ul",
        items: [
          "Python: 3.x",
          "Django: 5.x",
          "Environment: Local development",
        ],
      },
      { type: "h4", text: "Suggested investigation" },
      {
        type: "p",
        text: "Check the email validation and exception handling in the login serializer.",
      },
      { type: "h4", text: "Acceptance criteria" },
      {
        type: "ul",
        items: [
          "Invalid email formats return HTTP 400.",
          "Valid email formats continue to work.",
          "A regression test covers this behaviour.",
        ],
      },
    ],
  },
  {
    id: "good-pull-request",
    number: "6",
    title: "How to make a good pull request",
    blocks: [
      {
        type: "p",
        text: "A PR is a technical proposal, but it is also a communication document.",
      },
      {
        type: "p",
        text: "Imagine a maintainer opening your PR after a long day. They should be able to understand what happened without having to reverse-engineer your entire thought process.",
      },
      {
        type: "link",
        href: PLAYBOOK_CONTRIBUTING_URL,
        text: PLAYBOOK_CONTRIBUTING_URL,
      },
    ],
  },
  {
    id: "code-reviews",
    number: "7",
    title: "How to handle code reviews",
    blocks: [
      {
        type: "p",
        text: "This is where many beginners unintentionally damage their relationships with maintainers.",
      },
      { type: "p", text: "A reviewer says:" },
      {
        type: "quote",
        text: '"Why are you making another database query here? We already have the required object."',
      },
      { type: "p", text: "The wrong reaction is to feel personally attacked." },
      {
        type: "p",
        text: "The right reaction is to understand that the reviewer is evaluating the implementation, not your worth as a developer.",
      },
      { type: "h3", text: "The four types of review comments" },
      {
        type: "table",
        table: {
          headers: ["Comment", "What it means", "Your response"],
          rows: [
            ["Required change", "There is a bug or design problem", "Fix it"],
            ["Suggestion", "There may be a better approach", "Evaluate and discuss"],
            ["Question", "Reviewer needs clarification", "Explain your reasoning"],
            [
              "Nitpick",
              "Minor style or readability improvement",
              "Follow project conventions",
            ],
          ],
        },
      },
      { type: "h3", text: "How to respond professionally" },
      { type: "h4", text: "Scenario 1: Reviewer is correct" },
      { type: "p", text: "Reviewer" },
      { type: "quote", text: '"This will fail when the list is empty."' },
      { type: "p", text: "Good response" },
      {
        type: "quote",
        text: '"Good catch! I\'ve added handling for the empty-list case and included a regression test."',
      },
      { type: "h4", text: "Scenario 2: You don't understand the feedback" },
      { type: "p", text: "Reviewer" },
      { type: "quote", text: '"This should be handled at the service layer."' },
      { type: "p", text: "Good response" },
      {
        type: "quote",
        text: '"Could you clarify the reasoning behind moving this to the service layer? I want to make sure I understand the project\'s architectural convention before changing it."',
      },
      { type: "h4", text: "Scenario 3: You disagree" },
      { type: "p", text: "Reviewer" },
      { type: "quote", text: '"I think we should use a different approach."' },
      { type: "p", text: "Good response" },
      {
        type: "quote",
        text: '"I considered that approach as well. My reasoning for the current implementation was [reason]. However, I\'m open to changing it if the alternative better fits the existing architecture."',
      },
      { type: "h4", text: "Scenario 4: You need more time" },
      { type: "p", text: "Good response" },
      {
        type: "quote",
        text: '"Thanks for the feedback. I understand the requested changes. I\'ll need a little more time to implement and test them properly, and I\'ll update this PR when they\'re ready."',
      },
      { type: "h3", text: "Important review etiquette" },
      {
        type: "ol",
        items: [
          "Reply to review comments rather than silently pushing changes.",
          "Make requested changes in the existing PR.",
          "Reference commits when useful.",
          "Resolve conversations when the underlying concern has been addressed, following repository conventions.",
          "Don't mark unresolved disagreements as resolved just to make the PR look clean.",
          "Don't argue over personal preferences.",
          "Don't automatically accept suggestions you don't understand.",
          "If you disagree, explain the technical reasoning calmly.",
          "Thank reviewers for their time.",
          "Never take critical feedback personally.",
        ],
      },
      {
        type: "p",
        text: "If feedback is extensive, make a checklist so nothing gets missed.",
      },
      {
        type: "p",
        text: "GitHub specifically recommends continuing in the same PR rather than opening a new one for requested changes.",
      },
      { type: "h3", text: "What if nobody reviews your PR?" },
      { type: "p", text: "This is normal in open source." },
      {
        type: "p",
        text: "Maintainers may have jobs, exams, other responsibilities, or release deadlines.",
      },
      { type: "p", text: "A sensible approach:" },
      {
        type: "ul",
        items: [
          "Check whether CI is passing.",
          "Check whether the PR is ready for review.",
          "Wait a reasonable period, typically around a week unless the project specifies otherwise.",
          "Follow up politely in the existing PR.",
          "Avoid tagging individuals unnecessarily.",
        ],
      },
      {
        type: "example",
        label: "Example",
        paragraphs: [
          "Hi! Just following up on this PR whenever someone has time to review it.",
          "All requested checks are passing, and I've reviewed the changes locally. Please let me know if anything else is needed from my side.",
          "Thanks!",
        ],
      },
      {
        type: "p",
        text: "Do not repeatedly send the same message every day. GitHub's contributor guidance explicitly emphasizes patience and respecting maintainers' availability.",
      },
    ],
  },
  {
    id: "community-meetings",
    number: "8",
    title: "How to participate in community meetings",
    blocks: [
      {
        type: "p",
        text: "A lot of developers are comfortable writing code but become nervous when they have to speak in front of maintainers.",
      },
      {
        type: "p",
        text: "The best way to overcome this is to understand that community meetings are collaborative working sessions, not examinations.",
      },
      { type: "h3", text: "Before the meeting" },
      { type: "p", text: "Do these things:" },
      {
        type: "ol",
        items: [
          "Read the meeting agenda.",
          "Check previous meeting notes.",
          "Identify the topics relevant to your work.",
          "Prepare a short update.",
          "Write down questions beforehand.",
          "Check whether you need to share your screen or demonstrate anything.",
        ],
      },
      {
        type: "p",
        text: "Don't join a meeting completely unaware of what is being discussed.",
      },
      { type: "h3", text: "How to introduce yourself" },
      { type: "p", text: "Keep it under 30 seconds." },
      {
        type: "example",
        paragraphs: [
          "Hi everyone, I'm [Name]. I'm relatively new to the community and have been exploring the [project/component] area.",
          "I've recently been working on [issue/PR], where I've been focusing on [brief description].",
          "I'm looking forward to learning more about the project and contributing further. Thanks for having me!",
        ],
      },
      { type: "h3", text: "How to give a progress update" },
      { type: "p", text: "Use this simple framework:" },
      {
        type: "lead",
        text: "Completed → Current work → Blocker → Next step",
      },
      {
        type: "example",
        label: "Example",
        paragraphs: [
          "Quick update from my side:",
          "Completed: Set up the backend locally and traced the authentication flow.",
          "Current work: Implementing validation for the login endpoint.",
          "Blocker: I'm unsure whether the project expects validation at the serializer or service layer.",
          "Next step: I'll clarify the existing convention and add the relevant tests.",
          "That's where I am currently. Happy to take suggestions!",
        ],
      },
      {
        type: "p",
        text: "This format makes your update useful without taking over the meeting.",
      },
      { type: "h3", text: "How to present a PR in a meeting" },
      { type: "p", text: "Use a five-part presentation:" },
      { type: "h4", text: "01 Context" },
      {
        type: "quote",
        text: '"This PR addresses issue #123, where the login API was returning an incorrect response."',
      },
      { type: "h4", text: "02 Problem" },
      {
        type: "quote",
        text: '"The existing implementation didn\'t handle invalid email formats correctly."',
      },
      { type: "h4", text: "03 Implementation" },
      {
        type: "quote",
        text: '"I updated the serializer validation and added regression tests."',
      },
      { type: "h4", text: "04 Demonstration" },
      {
        type: "p",
        text: "Show the old behaviour, the new behaviour, and relevant test results.",
      },
      { type: "h4", text: "05 Discussion" },
      {
        type: "quote",
        text: '"I\'d particularly appreciate feedback on whether this validation belongs in the serializer or service layer."',
      },
      {
        type: "p",
        text: "Don't just show code on screen and read it aloud. Explain the problem and the impact of the change.",
      },
      { type: "h3", text: "After the meeting" },
      {
        type: "ul",
        items: [
          "Thank participants.",
          "Publish or update meeting notes if you're responsible for them.",
          "Convert agreed tasks into tracked issues.",
          "Update your PR based on decisions.",
          "Communicate any changed timelines.",
        ],
      },
      {
        type: "p",
        text: "Meetings should produce actionable outcomes, not just conversations. The Contributor Experience Handbook recommends agendas, accessible participation, written notes, and clear expectations for newcomer meetings.",
      },
    ],
  },
  {
    id: "mentorship",
    number: "9",
    title: "Building a relationship with a mentor",
    blocks: [
      {
        type: "p",
        text: "Mentorship is one of the most valuable parts of open source, particularly for students and early-career developers.",
      },
      {
        type: "p",
        text: "However, a productive mentor–mentee relationship needs structure.",
      },
      { type: "h3", text: "What a mentor should provide" },
      {
        type: "ul",
        items: [
          "Help understanding the project architecture.",
          "Guidance on selecting suitable issues.",
          "Feedback on implementation decisions.",
          "Explanation of community conventions.",
          "Help navigating difficult technical problems.",
          "Feedback on communication and collaboration.",
          "Advice on progressively taking ownership.",
        ],
      },
      { type: "h3", text: "What a mentee should provide" },
      {
        type: "ul",
        items: [
          "Consistent effort.",
          "Preparation before meetings.",
          "Independent investigation before asking questions.",
          "Regular progress updates.",
          "Honest communication about blockers.",
          "Willingness to accept feedback.",
          "Respect for the mentor's time.",
        ],
      },
      { type: "h3", text: "How to make mentorship effective" },
      {
        type: "table",
        table: {
          headers: ["Practice", "Recommendation"],
          rows: [
            ["Frequency", "Agree on a reasonable check-in schedule"],
            ["Communication", "Establish primary and backup channels"],
            ["Goals", "Define achievable short-term objectives"],
            ["Meetings", "Prepare questions beforehand"],
            ["Progress", "Share tangible updates"],
            ["Blockers", "Raise them early"],
            ["Feedback", "Apply it and demonstrate improvement"],
            ["Expectations", "Agree on response times and availability"],
          ],
        },
      },
      { type: "h3", text: "The right way to request mentorship" },
      {
        type: "p",
        text: "Don't approach someone with a generic request to mentor you indefinitely.",
      },
      {
        type: "p",
        text: "Instead, ask for a small, specific opportunity to learn.",
      },
      {
        type: "example",
        paragraphs: [
          "Hi [Name],",
          "I've been contributing to [Project] and have been particularly interested in the work happening around [specific area].",
          "I've been trying to understand the architecture and improve my contributions in this area.",
          "I really appreciate your experience with the project. Would you be open to occasionally providing feedback on my approach or helping me understand some of the larger architectural decisions?",
          "I completely understand if your schedule doesn't allow for regular mentorship. Even occasional guidance would be valuable.",
          "Thank you!",
        ],
      },
      { type: "h3", text: "A useful mentoring progression" },
      {
        type: "ol",
        items: [
          "Observe — Read discussions, watch how maintainers review PRs, and understand project conventions.",
          "Participate — Ask questions, attend meetings, and contribute to discussions.",
          "Contribute — Deliver small tasks independently and incorporate feedback.",
          "Own — Take responsibility for a component or a series of related issues.",
          "Collaborate — Help review other contributions and guide newcomers.",
          "Lead — Eventually take on design, triage, release, or maintainer responsibilities.",
        ],
      },
    ],
  },
  {
    id: "reputation",
    number: "10",
    title: "How to build a good reputation in a community",
    blocks: [
      {
        type: "p",
        text: "A common misconception is that the contributor with the most merged PRs is necessarily the most valuable.",
      },
      { type: "p", text: "Not true." },
      {
        type: "p",
        text: "A person who consistently delivers good work, helps others, understands the codebase, and communicates reliably can become much more valuable than someone who opens dozens of superficial PRs.",
      },
      { type: "h3", text: "What maintainers tend to value" },
      {
        type: "table",
        table: {
          headers: ["Behaviour", "Why it matters"],
          rows: [
            ["Reliability", "People know you will follow through"],
            ["Ownership", "You don't disappear when problems arise"],
            ["Technical understanding", "Your changes are easier to trust"],
            ["Communication", "Others understand your progress"],
            ["Humility", "You can learn from feedback"],
            ["Initiative", "You identify useful work independently"],
            ["Community involvement", "You help the entire project"],
            ["Documentation", "Your knowledge benefits future contributors"],
          ],
        },
      },
      { type: "h3", text: "Actions that build reputation" },
      {
        type: "ol",
        items: [
          "Fix an issue and stay involved until it is merged.",
          "Help another contributor understand a problem.",
          "Improve documentation when you notice gaps.",
          "Review PRs in areas you understand.",
          "Attend meetings consistently.",
          "Share useful technical findings.",
          "Follow up on things you commit to doing.",
          "Help maintainers reproduce bugs.",
          "Be honest when you don't know something.",
          "Give credit to people who helped you.",
        ],
      },
      { type: "h3", text: "Don't chase contribution counts" },
      { type: "p", text: "Avoid:" },
      {
        type: "ul",
        items: [
          "Making unnecessary one-line PRs purely for statistics.",
          "Splitting trivial changes into many PRs.",
          "Copying changes from AI without understanding them.",
          "Opening duplicate issues.",
          "Competing with other contributors.",
          "Treating maintainers as gatekeepers to be impressed.",
        ],
      },
      {
        type: "p",
        text: "The objective is to become a useful member of the project, not to maximize your GitHub contribution graph.",
      },
    ],
  },
  {
    id: "difficult-situations",
    number: "11",
    title: "Handling difficult situations",
    blocks: [
      {
        type: "p",
        text: "Not every interaction in an open-source community will be pleasant.",
      },
      {
        type: "p",
        text: "New contributors need to understand how to handle disagreements, delays, mistakes, and misunderstandings.",
      },
      { type: "h3", text: "Situation A: Your PR gets rejected" },
      { type: "p", text: "First, understand why." },
      { type: "p", text: "A PR can be rejected because:" },
      {
        type: "ul",
        items: [
          "The feature doesn't align with the roadmap.",
          "The implementation duplicates existing functionality.",
          "The proposed architecture isn't suitable.",
          "The issue was misunderstood.",
          "The project has decided not to support that behaviour.",
        ],
      },
      {
        type: "p",
        text: "A rejection isn't necessarily a reflection of your technical ability.",
      },
      {
        type: "example",
        label: "Respond",
        paragraphs: [
          "Thanks for reviewing this and explaining the reasoning.",
          "I understand why the current approach doesn't fit the project's direction. I'll take this feedback into account for future contributions.",
          "If there's a smaller or alternative improvement in this area that would be useful, I'd be happy to explore it.",
        ],
      },
      { type: "h3", text: "Situation B: You disagree with a maintainer" },
      {
        type: "p",
        text: "Don't turn a technical discussion into a personal disagreement.",
      },
      { type: "p", text: "Use evidence:" },
      {
        type: "ul",
        items: [
          "Existing implementation.",
          "Performance measurements.",
          "Test results.",
          "Documentation.",
          "Project architecture.",
          "Concrete trade-offs.",
        ],
      },
      {
        type: "p",
        text: "If the discussion becomes circular, suggest a short call and summarize the decision publicly afterward.",
      },
      { type: "h3", text: "Situation C: You made a mistake" },
      { type: "p", text: "Own it." },
      {
        type: "p",
        text: "Don't hide the issue or blame another contributor.",
      },
      {
        type: "example",
        label: "Example",
        paragraphs: [
          "I identified an issue in my implementation that I missed during testing.",
          "I've reproduced it locally and am working on a fix. I'll add a regression test as well so that this case is covered going forward.",
          "Apologies for the oversight.",
        ],
      },
      { type: "h3", text: "Situation D: A maintainer is unresponsive" },
      {
        type: "p",
        text: "Give them time. Check project activity, existing review expectations, and whether the issue is still relevant.",
      },
      {
        type: "p",
        text: "If there is no response after a reasonable interval, follow up once in the existing thread.",
      },
      {
        type: "p",
        text: "If the community is inactive, consider whether another project would be a better place to invest your time.",
      },
      { type: "h3", text: "Situation E: You receive disrespectful treatment" },
      {
        type: "p",
        text: "Respecting maintainers doesn't mean accepting harassment.",
      },
      {
        type: "ul",
        items: [
          "Keep technical disagreements professional.",
          "Refer to the project's Code of Conduct.",
          "Use the designated reporting process for harassment or discrimination.",
          "Preserve relevant evidence.",
          "Contact the appropriate community leadership when necessary.",
        ],
      },
      {
        type: "p",
        text: "Healthy communities expect respect in both directions.",
      },
    ],
  },
  {
    id: "common-mistakes",
    number: "12",
    title: "Common mistakes new contributors make",
    blocks: [
      {
        type: "p",
        text: "This is a practical list worth sharing with every newcomer.",
      },
      {
        type: "table",
        table: {
          headers: ["Mistake", "Better practice"],
          rows: [
            ['Asking "What should I do?" immediately', "Explore the repository first"],
            ["DMing maintainers randomly", "Use official public channels"],
            ["Claiming too many issues", "Focus on one manageable task"],
            ["Coding before understanding the issue", "Clarify requirements first"],
            ["Opening massive PRs", "Keep changes focused"],
            ["Submitting without tests", "Test and provide evidence"],
            ["Asking for reviews repeatedly", "Follow up patiently"],
            ["Taking feedback personally", "Treat it as engineering discussion"],
            ["Disappearing when blocked", "Communicate early"],
            ["Asking for mentorship immediately", "Build a working relationship"],
            ["Attending meetings silently forever", "Prepare and contribute gradually"],
            ["Using AI-generated code blindly", "Understand and verify every change"],
            ["Only contributing code", "Also help with docs, reviews and discussions"],
            ["Leaving PRs abandoned", "Close or update them responsibly"],
          ],
        },
      },
    ],
  },
  {
    id: "thirty-day-plan",
    number: "13",
    title: "A practical 30-day contributor development plan",
    blocks: [
      {
        type: "p",
        text: "For students who have never participated in an open-source community, I would recommend a structured first month rather than immediately asking them to complete a large feature.",
      },
      { type: "h3", text: "Week 1 — Understand the community" },
      { type: "p", text: "Days 1–7" },
      { type: "p", text: "Goal: Become comfortable navigating the project." },
      {
        type: "ul",
        items: [
          "Read README and CONTRIBUTING.md.",
          "Understand the project's purpose.",
          "Set up the development environment.",
          "Explore existing issues and PRs.",
          "Join the official communication channel.",
          "Introduce yourself.",
          "Attend one community meeting if possible.",
        ],
      },
      {
        type: "p",
        text: "Deliverable: A short document explaining the project architecture and contribution workflow.",
      },
      { type: "h3", text: "Week 2 — First contribution" },
      { type: "p", text: "Days 8–14" },
      { type: "p", text: "Goal: Understand the issue-to-PR workflow." },
      {
        type: "ul",
        items: [
          "Identify a suitable issue.",
          "Read its history.",
          "Communicate your intention to work on it.",
          "Understand the affected code.",
          "Implement a small change.",
          "Add relevant tests.",
          "Open a PR with a proper description.",
        ],
      },
      { type: "p", text: "Deliverable: One meaningful PR." },
      { type: "h3", text: "Week 3 — Collaboration and review" },
      { type: "p", text: "Days 15–21" },
      { type: "p", text: "Goal: Learn how to collaborate with reviewers." },
      {
        type: "ul",
        items: [
          "Respond to review comments.",
          "Improve the implementation.",
          "Attend a community meeting.",
          "Present your contribution briefly.",
          "Review another contributor's PR if qualified.",
          "Help someone with a setup or documentation question.",
        ],
      },
      {
        type: "p",
        text: "Deliverable: A reviewed and improved contribution, plus active community participation.",
      },
      { type: "h3", text: "Week 4 — Become a regular contributor" },
      { type: "p", text: "Days 22–30" },
      { type: "p", text: "Goal: Move beyond your first PR." },
      {
        type: "ul",
        items: [
          "Identify a second contribution.",
          "Explore a more substantial part of the codebase.",
          "Share a useful technical finding.",
          "Help another newcomer.",
          "Discuss future contribution opportunities.",
          "Reflect on feedback and improvement areas.",
        ],
      },
      {
        type: "p",
        text: "Deliverable: A contribution roadmap for the next month.",
      },
      {
        type: "p",
        text: "The dates are suggested milestones, not deadlines. Volunteer communities operate at different speeds, and a PR awaiting review should not prevent someone from learning other parts of the project.",
      },
    ],
  },
  {
    id: "daily-weekly-habits",
    number: "14",
    title: "The contributor's daily and weekly habits",
    blocks: [
      {
        type: "p",
        text: "Good community participation comes from small, consistent habits.",
      },
      { type: "h3", text: "Daily (when actively contributing)" },
      {
        type: "ul",
        items: [
          "Check notifications and assigned conversations.",
          "Update your issue or PR if something meaningful changes.",
          "Communicate blockers.",
          "Spend time understanding the codebase.",
          "Respond to questions from collaborators.",
        ],
      },
      { type: "h3", text: "Weekly" },
      {
        type: "ul",
        items: [
          "Review your progress.",
          "Check the project's discussions.",
          "Attend a meeting where practical.",
          "Review a relevant PR.",
          "Identify the next useful task.",
          "Make sure nobody is waiting on an update you promised.",
        ],
      },
      {
        type: "p",
        text: "A simple status update is better than disappearing for two weeks and returning with a huge PR.",
      },
    ],
  },
  {
    id: "progression-levels",
    number: "15",
    title: "How to know whether you're becoming a good contributor",
    blocks: [
      {
        type: "p",
        text: "Don't measure success only by the number of merged PRs.",
      },
      { type: "p", text: "Use these progression levels:" },
      {
        type: "table",
        table: {
          headers: ["Level", "Evidence of progress"],
          rows: [
            ["Beginner", "Can set up the project and understand basic workflows"],
            [
              "Active contributor",
              "Can independently identify and fix small issues",
            ],
            [
              "Reliable contributor",
              "Consistently delivers reviewed, tested changes",
            ],
            [
              "Experienced contributor",
              "Understands specific components and helps others",
            ],
            [
              "Core contributor",
              "Participates in design, triage and project planning",
            ],
            [
              "Maintainer",
              "Has trusted responsibility for project decisions and operations",
            ],
          ],
        },
      },
      {
        type: "p",
        text: "This progression is not automatic or guaranteed. Different projects have different governance and maintainer-selection processes.",
      },
      {
        type: "p",
        text: "The Linux Foundation's 2026 contributor research also describes contributor growth as a gradual process in which trust develops through repeated, reliable participation rather than simply requesting more responsibility.",
      },
    ],
  },
  {
    id: "contribution-checklist",
    number: "16",
    title: "A reusable checklist for every contribution",
    blocks: [
      {
        type: "p",
        text: "This is the checklist I'd actually ask students to follow before submitting work.",
      },
      { type: "checklist" },
    ],
  },
]

export const PLAYBOOK_CLOSING = {
  title: "The principle to remember",
  heading: "Be someone the community can rely on.",
  paragraphs: [
    "Your first PR demonstrates that you can contribute code.",
    "Your subsequent contributions demonstrate that you can collaborate.",
    "Your consistency demonstrates that you can be trusted.",
    "Your willingness to help others demonstrates that you are becoming part of the community.",
  ],
  goal: "Ultimately, the goal isn't to produce 50 students who have each merged one PR. It's to produce 50 developers who know how to enter an unfamiliar engineering community, understand its culture, communicate with experienced engineers, contribute responsibly, and eventually become people who help that community grow.",
  last: "That is a much more valuable skill than simply knowing Git commands.",
}
