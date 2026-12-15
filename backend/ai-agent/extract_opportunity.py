import os
from dotenv import load_dotenv
from google import genai
from google.genai import types
from src.schemas.opportunity import OpportunitySchema

# 1. Load API Key
load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# 2. Here is a REAL messy, unstructured announcement you would find on Telegram or LinkedIn:
messy_announcement = """
SOFTWARE ENGINEER (AI & EDTECH SOLUTIONS)

Job Title: Software Engineer (AI & EdTech Solutions)
Advertisement Code: CEE-AI-0052
Organization: Camara Education Ethiopia
Sector/Category: Artificial Intelligence, EdTech, Digital Learning
Required Number: 2 (Two)
Level: Non‑Management (Technical grade)
Employment Type: Full‑Time
Contract Duration: Initial 12 months (with possibility of extension based on performance and funding availability)
Duty Station: Addis Ababa, Ethiopia (with occasional travel to project sites across Ethiopia for deployment, training, and user testing)
Reports To: Technical Manager (as part of the Product Development Team)
Application Deadline: November 23, 2026
ABOUT CAMARA EDUCATION

Camara Education is an international NGO whose mission is to transform education through technology to empower disadvantaged learners, particularly those in underserved and rural communities. Founded in Dublin, Ireland, in 2005, Camara currently operates four education hubs across Africa: Ethiopia, Kenya, Zambia, and Tanzania.

Camara Education Ethiopia delivers digital education solutions to schools and educational institutions throughout the country. Our interventions include Digital Learning Hubs, curriculum-aligned digital learning content, offline AI solutions, teacher professional development, digital and AI skills training, ICT infrastructure support, and ongoing monitoring and evaluation of learning outcomes and digital skills development.

Since partnering with the Federal Ministry of Education in 2011, Camara Ethiopia has installed 81,340 computers in 3,295 schools, trained 21,188 educators, and impacted more than 2.8 million learners.

POSITION OVERVIEW

Under the supervision of the Technical Manager, the Software Engineer will be part of Camara Ethiopia's Product Development Team. They will design, build, test, and maintain the web, mobile, and offline software products and AI solutions that power Camara's digital education programmes, from learning platforms and offline content systems to data and reporting tools.

Their primary role is product development and AI. They will also take part in training, deployment, and other technical work when programmes need it, such as rolling out new products to schools and Digital Learning Hubs, training staff and teachers to use them, and supporting users in the field. This hands-on exposure keeps products grounded in real classroom conditions, including low connectivity and limited devices.

The role suits a self-directed engineer who enjoys building useful products, is curious about applied AI, and is committed to improving education through technology. The successful candidate will also play a key role in supporting Camara Ethiopia's overall strategic plan.

Note__: The position requires regular collaboration with Camara teams in Ireland, the UK, Kenya, Tanzania, and Zambia.

KEY DUTIES & RESPONSIBILITIES

Product Design and Full-Stack Development (Primary)

Design, build, test, and maintain web applications, mobile apps, and offline-capable software for Camara programmes and projects, covering front end, back end, databases, and APIs.
Continuously enhance and maintain the Camara Learning Management System (CLMS) and digitise training materials, user guides, and contents.
Turn programme, operations, and user needs into clear requirements, user stories, technical designs, and product roadmaps with the Product Development Team.
Build products that work in low-connectivity, low-resource school settings (offline-first, lightweight, and compatible with older devices).
Write clean, documented, and reusable code, and follow agreed coding standards, version control, and code review practices.
Plan and ship regular releases, and manage versions, updates, and bug fixes.
Internal Systems and Operations Tools/Systems (Primary)

Design, build, and maintain tools adapted from existing platforms for project management and communications, including activity planning, task and milestone tracking, work plans, and progress dashboards.
Enhance and maintain a digital inventory control system for computers, spare parts, and Hub equipment, covering stock levels, asset tracking, refurbishment status, movements between sites, and low-stock alerts.
Enhance and maintain our end-to-end digital financial management tools/systems with Finance, covering budgets, requests and approvals, expenses, payment tracking, advance settlements, procurement, reconciliation, and donor/management reporting, with clear audit trails and access controls.
Update, maintain, secure, and improve Camara Ethiopia's website, including content updates, performance, backups, and analytics.
Build tools/systems needed for day-to-day operations as required, such as HR and leave tracking, reporting forms, and workflow automation.
Gather requirements from Finance, Operations, and Programme staff, train users, and provide ongoing support and improvements for Camara systems/tools.
Develop digital communication and information materials that raise awareness, strengthen partnerships, and support fundraising.
AI Solutions Development and Deployment (Primary)

In collaboration with the Camara AI Specialist, develop, integrate, and improve Camara's AI solutions, adapted from existing tools, including offline and web-based AI tools.
Select, customize, test, and deploy AI models (including locally hosted models), and use techniques such as retrieval-augmented generation (RAG), prompt design, and fine-tuning where suitable.
Evaluate AI outputs for accuracy, curriculum alignment, language quality, bias, and safety for learners, and put safeguards in place.
Track AI performance and usage, and recommend improvements or alternative approaches.
Keep up with new AI tools and practices, and test those that fit low-connectivity school settings.
Data, Integration, Systems, and Reporting (Primary)

Design and maintain databases, data pipelines, and integrations between Camara's platforms, content repositories, and reporting tools.
Build data collection tools, dashboards, and automated reports that support programme monitoring, evaluation, and decision-making.
Implement security, access control, backup, and data protection practices, including for learner data and children's information.
Automate deployment, monitoring, and maintenance tasks with scripts and tools.
Collect and analyse product usage and programme data to measure adoption and impact.
Prepare technical reports, product documentation, case studies, and lessons learned for management, donors, and partners.
User Research, Testing, and Quality Assurance (Primary)

Plan and run user testing with teachers, learners, and field staff, and turn feedback into prioritised improvements.
Test products for functionality, usability, performance, and security before release.
Work with programme and content teams so that digital tools align with local curriculum and classroom needs.
Document system designs, configurations, user guides, and procedures so work can be handed over and repeated.
Deployment, Technical Support, and Training

Deploy and configure software, content, and AI solutions on Digital Learning Hub servers and school devices, including offline update methods.
Join field visits for pilots, rollouts, and user testing in assigned regions.
Act as second-level support for product and AI issues escalated by Officers, Specialists, and schools.
Train Camara staff, teachers, school leaders, and ICT focal persons to use Camara's digital products and AI solutions, contributing to ToT programmes.
WHAT WE OFFER

Salary and benefits according to Camara Ethiopia's pay scale and policies.
Hands-on work building digital education and AI products used at national scale, with technical mentoring and professional development.
Expected start date: As soon as possible.
SAFEGUARDING & EQUAL OPPORTUNITY

Equal Opportunity: Camara Education is an equal opportunity employer. Open to Ethiopian nationals only.
Safeguarding: Camara is committed to preventing any type of unwanted behavior at work (including sexual harassment, exploitation and abuse, lack of integrity, and financial misconduct) and to promoting the welfare of children and beneficiaries. Successful candidates will be required to complete comprehensive background screening, reference checks, and criminal records checks.
Requirements
QUALIFICATIONS & REQUIREMENTS

Education

Bachelor's Degree in Artificial Intelligence, Data Science, Software Engineering, Computer Engineering, Computer Science, Information Technology, Information Systems, or another relevant field.
Experience

At least 2 years of professional experience in full-stack software development, including web or mobile applications used in production.
Demonstrated experience building or integrating AI or machine learning features (e.g., language model applications, chatbots, recommendation or analytics tools).
Experience working in a product or agile team with version control, code review, and release practices.
Note for candidates with less than 2 years of experience: Must demonstrate relevant volunteer/internship experience with a recognized organization, a strong portfolio of deployed projects (public code repository or live application), or outstanding academic performance during university studies.
Technical Competencies & Skills:

Advanced Coding: Front-end and back-end development (e.g., JavaScript/TypeScript with React or similar frameworks; Python, Node.js, or PHP on the back end).
Databases & APIs: Strong knowledge of databases (SQL, and preferably NoSQL), API design (REST), and data handling/visualisation.
AI & ML Integration: Practical experience building with AI models and tools (language model APIs, prompt design, RAG, and deploying models/inference locally).
DevOps & Infrastructure: Version control (Git), testing and deployment practices, familiarity with containers (Docker), Linux, and basic cybersecurity.
Offline-First Design: Understanding of offline-first and low-bandwidth design (progressive web apps, caching, data synchronisation).
Business Systems: Experience building business/management information systems (project management, inventory, finance/accounting workflows) and maintaining websites with CMS platforms like WordPress.
Tools: Proficiency in Google Workspace, professional email communication, and advanced spreadsheet skills for data analysis.
"""

print("Sending messy text to Gemini with strict Pydantic Schema...\n")

# 3. Request structured output from Gemini
from src.services.gemini_client import get_primary_model

response = client.models.generate_content(
    model=get_primary_model(),
    contents=f"Extract the opportunity details from this text:\n\n{messy_announcement}",
    config=types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=OpportunitySchema, # <--- ENFORCING OUR PYDANTIC SCHEMA!
        temperature=0.0, # Deterministic: zero randomness
    ),
)

# 4. Parse the output into our real Python Pydantic object
extracted_data = OpportunitySchema.model_validate_json(response.text)

print("✅ SUCCESS! Extracted Clean Structured Object:\n")
print(f"📌 Title:         {extracted_data.title}")
print(f"🏢 Company:       {extracted_data.organization}")
print(f"🏷️  Type:          {extracted_data.opportunity_type}")
print(f"📅 Deadline:      {extracted_data.deadline}")
print(f"🌍 Remote:        {extracted_data.is_remote}")
print(f"📍 Location:      {extracted_data.location}")
print(f"🛠️  Skills:        {extracted_data.mandatory_skills}")
print(f"⚠️  Dealbreakers:  {extracted_data.dealbreakers}")