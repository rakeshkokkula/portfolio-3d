// All portfolio content lives here (from Rakesh's LinkedIn).
export const PROFILE = {
  name: 'Rakesh Kumar Kokkula',
  title: 'Senior Developer · Technical Lead',
  tagline: 'Scaling apps with Node, React and Azure',
  linkedin: 'https://www.linkedin.com/in/rakeshkokkula/',
  location: 'Hyderabad, Telangana, India',
  summary:
    'Senior developer and technical lead with 6+ years building web and mobile products end to end: healthcare scheduling and HIPAA-compliant telehealth, AI clinical documentation, HR platforms and e-commerce. I work across React, React Native, Node.js and Azure, and enjoy turning complex problems into simple, reliable software.',
}

// skills listed on his LinkedIn experience entries
export const SKILLS = [
  { group: 'Frontend', items: ['React.js', 'React Native', 'Redux', 'Figma to UI'] },
  { group: 'Backend', items: ['Node.js', 'Express', 'GraphQL', 'REST APIs', 'Python', 'Knex.js'] },
  { group: 'Data', items: ['PostgreSQL', 'SQL', 'Cloud Firestore', 'Firebase'] },
  { group: 'Cloud', items: ['Microsoft Azure', 'Azure VMs', 'GCP App Engine'] },
  { group: 'Integrations', items: ['OpenAI APIs', 'Athenahealth EHR', 'Stripe', 'Razorpay', 'Google Fit'] },
]

export const COLLEGE = {
  x: 40,
  name: 'Malla Reddy College of Engineering & Technology',
  degree: 'B.Tech · Electronics and Communications Engineering',
  joined: 2016,
  passed: 2019,
}

export const COMPANIES = [
  {
    key: 'oneteksol', x: 95, w: 12, d: 10, floors: 2, kind: 'office', seed: 101, accent: '#5dcaa5',
    sign: 'ONETEKSOL', name: 'Oneteksol Pvt Ltd', role: 'Software Engineering Trainee', dates: 'Mar 2020 – Aug 2020', year: '2020',
    points: ['JavaScript, React and Node.js', 'UI enhancements and bug fixes'],
    resume: [
      'Contributed to web application development with JavaScript, React and Node.js under senior engineer guidance.',
      'Implemented UI enhancements and fixed bugs based on business requirements; became productive within a short onboarding period.',
    ],
  },
  {
    key: 'musquare', x: 130, w: 14, d: 12, floors: 5, kind: 'glass', seed: 202, accent: '#85b7eb',
    sign: 'MUSQUARE', name: 'Musquare Technologies', role: 'Software Engineer → Senior Software Engineer', dates: 'Aug 2020 – Dec 2022', year: '2020–22',
    points: ['HR platform for 1,000+ users (Humanwrk)', 'Healpha, React Native fitness and e-commerce apps', 'Mentored 3+ developers'],
    roles: [
      { role: 'Senior Software Engineer', dates: 'Apr 2022 – Dec 2022' },
      { role: 'Software Engineer', dates: 'Aug 2020 – Apr 2022' },
    ],
    resume: [
      'Built and optimized a full-stack HR management platform (Humanwrk) for 1,000+ active users with React and Node.js/Express, improving page load times by 35%.',
      'Designed REST and GraphQL APIs with optimized SQL (Knex.js), cutting API response times by 30% across core workflows.',
      'Owned 8–10 core modules from design to deployment, mentored 3+ junior developers and reduced production defects by 25% through code review and testing.',
      'Built a cross-platform React Native fitness app with Google Fit and Firebase auth, with the backend on GCP App Engine at 99.9% uptime.',
      'Shipped a React / React Native e-commerce platform with Redux and PCI-DSS compliant Stripe and Razorpay payments, published on Google Play.',
    ],
  },
  {
    key: 'allserv-events', x: 172, w: 26, d: 16, floors: 7, kind: 'glass', seed: 303, accent: '#f2b134',
    sign: 'ALLSERV EVENTS & SERVICES', name: 'AllServ Events & Services', role: 'Senior Software Engineer', dates: 'Jan 2023 – Jul 2026', year: '2023–26',
    billboards: [{ label: 'CareSMS', color: '#9fe1cb' }, { label: 'Skorboard', color: '#b5d4f4' }],
    points: ['CareSMS telehealth: 50% fewer cancellations', 'AI clinical notes: 40%+ less documentation time', 'Athenahealth EHR + Stripe integration'],
    resume: [
      'Architected a healthcare scheduling platform (CareSMS) with 15-week advance provider scheduling, reducing appointment cancellations by 50% and lifting daily completion rates above 60% through routing and clustering algorithms.',
      'Developed a HIPAA-compliant, AI-powered telehealth platform using OpenAI APIs: real-time transcription (90% accuracy), automated SOAP notes for 80%+ of visits and translation across 10+ languages, cutting provider documentation time by 40%+.',
      'Led end-to-end integration with the Athenahealth EHR and Stripe, embedding telehealth workflows into clinical systems with real-time operational dashboards.',
      'Built a Python audio noise-reduction API that improved call clarity by 20%+, plus secure messaging with personalized alerting.',
      'Engineered a clinical pattern-analysis system that turns telehealth encounters into actionable recommendations under strict data-security controls.',
    ],
  },
  {
    key: 'allserv-tech', x: 222, w: 14, d: 14, floors: 16, kind: 'tower', seed: 404, accent: '#d4241f',
    sign: 'ALLSERV TECHNOLOGIES', name: 'AllServ Technologies Pvt. Ltd.', role: 'Senior Developer · Technical Lead', dates: 'Aug 2026 – Present', year: '2026',
    points: ['Leading the team behind CareSMS telehealth', 'Architecture, code reviews and mentoring', 'Node, React and Azure at scale'],
    resume: [
      'Lead the engineering team building the CareSMS healthcare platform: provider scheduling (50% fewer cancellations, 60%+ daily completion) and HIPAA-compliant AI telehealth (40%+ less documentation time).',
      'Own the technical direction and architecture across React, React Native, Node.js and Azure: system design, API standards and scaling decisions.',
      'Plan and break down work with product, run sprint planning, and review all major designs and pull requests to keep quality and delivery on track.',
      'Mentor and unblock developers through pairing, code reviews and design discussions, and set the team’s engineering practices for testing, security and data privacy.',
      'Oversee integrations with the Athenahealth EHR, Stripe and OpenAI APIs, and keep real-time operational dashboards and patient-data security controls reliable in production.',
    ],
  },
]

export const ROAD_END = 270
