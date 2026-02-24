#!/usr/bin/env python3
"""Generate the Soccer Dashboard Setup Guide PDF."""

from fpdf import FPDF


class SetupGuidePDF(FPDF):
    """Custom PDF class with headers, footers, and helper methods."""

    def header(self):
        if self.page_no() > 1:
            self.set_font("Helvetica", "I", 8)
            self.set_text_color(120, 120, 120)
            self.cell(0, 10, "Soccer Dashboard - Setup Guide", align="C", new_x="LMARGIN", new_y="NEXT")
            self.line(10, 18, 200, 18)
            self.ln(2)

    def footer(self):
        self.set_y(-15)
        self.set_font("Helvetica", "I", 8)
        self.set_text_color(120, 120, 120)
        self.cell(0, 10, f"Page {self.page_no()}/{{nb}}", align="C")

    def title_page(self):
        self.add_page()
        self.ln(50)
        self.set_font("Helvetica", "B", 32)
        self.set_text_color(34, 120, 50)
        self.cell(0, 20, "Soccer Dashboard", align="C", new_x="LMARGIN", new_y="NEXT")
        self.set_font("Helvetica", "", 20)
        self.set_text_color(60, 60, 60)
        self.cell(0, 14, "Setup Guide", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(10)
        self.set_font("Helvetica", "", 12)
        self.set_text_color(100, 100, 100)
        self.cell(0, 8, "Everything you need to install and get started", align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 8, "as a contributor to the Soccer Dashboard project.", align="C", new_x="LMARGIN", new_y="NEXT")
        self.ln(30)
        self.set_font("Helvetica", "I", 10)
        self.set_text_color(140, 140, 140)
        self.cell(0, 8, "Written for macOS  |  February 2026", align="C", new_x="LMARGIN", new_y="NEXT")
        self.cell(0, 8, "github.com/bugheadbee/Soccer-Dashboard", align="C", new_x="LMARGIN", new_y="NEXT")

    def section_heading(self, number, title):
        self.ln(6)
        self.set_font("Helvetica", "B", 18)
        self.set_text_color(34, 120, 50)
        self.cell(0, 12, f"{number}. {title}", new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(34, 120, 50)
        self.line(10, self.get_y(), 80, self.get_y())
        self.ln(4)

    def sub_heading(self, title):
        self.ln(3)
        self.set_font("Helvetica", "B", 13)
        self.set_text_color(50, 50, 50)
        self.cell(0, 9, title, new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def body_text(self, text):
        self.set_font("Helvetica", "", 10)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 6, text, new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def step(self, number, text):
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(34, 120, 50)
        x = self.get_x()
        self.cell(18, 6, f"Step {number}:", new_x="END")
        self.set_font("Helvetica", "", 10)
        self.set_text_color(40, 40, 40)
        self.multi_cell(0, 6, text, new_x="LMARGIN", new_y="NEXT")
        self.ln(1)

    def code_block(self, code):
        self.set_font("Courier", "", 9)
        self.set_fill_color(240, 240, 240)
        self.set_text_color(30, 30, 30)
        self.set_draw_color(200, 200, 200)
        x = self.get_x() + 5
        y = self.get_y()
        lines = code.strip().split("\n")
        block_height = len(lines) * 5.5 + 6
        # Check if we need a page break
        if y + block_height > 270:
            self.add_page()
            y = self.get_y()
        self.rect(x, y, 175, block_height, style="DF")
        self.set_xy(x + 3, y + 3)
        for i, line in enumerate(lines):
            self.set_x(x + 3)
            self.cell(0, 5.5, line, new_x="LMARGIN", new_y="NEXT")
        self.ln(3)

    def bullet(self, text, bold_prefix=""):
        self.set_x(15)
        self.set_font("Helvetica", "", 10)
        self.set_text_color(34, 120, 50)
        self.cell(5, 6, "-", new_x="END")
        self.set_text_color(40, 40, 40)
        if bold_prefix:
            self.set_font("Helvetica", "B", 10)
            self.cell(self.get_string_width(bold_prefix) + 1, 6, bold_prefix, new_x="END")
            self.set_font("Helvetica", "", 10)
        self.multi_cell(0, 6, text, new_x="LMARGIN", new_y="NEXT")

    def tip_box(self, text):
        self.ln(2)
        self.set_fill_color(235, 245, 235)
        self.set_draw_color(34, 120, 50)
        y = self.get_y()
        if y + 20 > 270:
            self.add_page()
            y = self.get_y()
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(34, 120, 50)
        self.set_x(15)
        self.cell(0, 6, "TIP", new_x="LMARGIN", new_y="NEXT")
        self.set_x(15)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(40, 80, 40)
        self.multi_cell(170, 5, text, new_x="LMARGIN", new_y="NEXT")
        self.ln(3)

    def warning_box(self, text):
        self.ln(2)
        self.set_fill_color(255, 245, 230)
        self.set_draw_color(200, 150, 50)
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(180, 120, 0)
        self.set_x(15)
        self.cell(0, 6, "IMPORTANT", new_x="LMARGIN", new_y="NEXT")
        self.set_x(15)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(120, 80, 0)
        self.multi_cell(170, 5, text, new_x="LMARGIN", new_y="NEXT")
        self.ln(3)


def build_pdf():
    pdf = SetupGuidePDF()
    pdf.alias_nb_pages()
    pdf.set_auto_page_break(auto=True, margin=20)

    # ── Title page ──
    pdf.title_page()

    # ── Table of Contents ──
    pdf.add_page()
    pdf.set_font("Helvetica", "B", 20)
    pdf.set_text_color(34, 120, 50)
    pdf.cell(0, 14, "Table of Contents", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)

    toc = [
        ("1", "What You Will Be Installing"),
        ("2", "Create a GitHub Account"),
        ("3", "Install Homebrew (Package Manager)"),
        ("4", "Install Git"),
        ("5", "Install Node.js"),
        ("6", "Install Python"),
        ("7", "Install Visual Studio Code (Code Editor)"),
        ("8", "Clone the Project from GitHub"),
        ("9", "Set Up the Frontend"),
        ("10", "Set Up the Backend"),
        ("11", "Set Up Firebase Access"),
        ("12", "Daily Workflow: How to Contribute"),
        ("13", "Common Git Commands Cheat Sheet"),
        ("14", "Troubleshooting"),
    ]
    for num, title in toc:
        pdf.set_font("Helvetica", "", 11)
        pdf.set_text_color(60, 60, 60)
        pdf.cell(12, 8, num + ".")
        pdf.cell(0, 8, title, new_x="LMARGIN", new_y="NEXT")

    # ──────────────────────────────────────────────
    # Section 1: What You Will Be Installing
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("1", "What You Will Be Installing")
    pdf.body_text(
        "Before we start, here is a quick overview of every tool you will install "
        "and what it does. Don't worry - we will walk through each one step by step."
    )
    pdf.ln(2)
    tools = [
        ("GitHub Account - ", "where our code lives online, so we can collaborate."),
        ("Homebrew - ", "a tool that makes installing other software easy on Mac."),
        ("Git - ", "tracks changes to our code and lets us work together without overwriting each other's work."),
        ("Node.js (v18+) - ", "runs the JavaScript code for the website (the frontend)."),
        ("Python (v3.9+) - ", "runs the backend server that processes data."),
        ("Visual Studio Code - ", "the code editor where you will read and write code."),
        ("Firebase CLI - ", "command line tools for our database and hosting."),
    ]
    for bold, rest in tools:
        pdf.bullet(rest, bold_prefix=bold)
    pdf.ln(3)
    pdf.body_text(
        "Total time estimate: about 30-45 minutes depending on your internet speed."
    )

    # ──────────────────────────────────────────────
    # Section 2: Create a GitHub Account
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("2", "Create a GitHub Account")
    pdf.body_text(
        "GitHub is where our project code lives. You need an account to contribute."
    )
    pdf.step("1", 'Open your web browser and go to: https://github.com')
    pdf.step("2", 'Click the green "Sign up" button in the top right corner.')
    pdf.step("3", "Enter your email address, create a password, and choose a username.")
    pdf.tip_box(
        "Pick a username you are comfortable sharing - other developers will see it. "
        "Something like your first name + last initial works well (e.g., \"alexm\" or \"alex-martinez\")."
    )
    pdf.step("4", "Complete the verification puzzle and click \"Create account\".")
    pdf.step("5", "Check your email for a verification code and enter it on GitHub.")
    pdf.step("6", "You can skip the personalization questions - just click \"Skip this for now\" at the bottom.")
    pdf.ln(3)
    pdf.sub_heading("Tell Dad Your Username")
    pdf.body_text(
        "Once your account is created, tell your dad your GitHub username. "
        "He needs to add you as a collaborator to the Soccer Dashboard project so you can "
        "push code changes."
    )

    # ──────────────────────────────────────────────
    # Section 3: Install Homebrew
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("3", "Install Homebrew (Package Manager)")
    pdf.body_text(
        "Homebrew is a tool that makes it easy to install software on your Mac. "
        "Think of it like an App Store but for developer tools."
    )

    pdf.sub_heading("Open Terminal")
    pdf.step("1", "Press Command + Space on your keyboard to open Spotlight Search.")
    pdf.step("2", 'Type "Terminal" and press Enter. A window with a command line will open.')
    pdf.tip_box(
        "Terminal is where you type commands to install software and run the project. "
        "It may look intimidating at first, but you will get the hang of it quickly. "
        "Just type (or paste) the commands exactly as shown and press Enter."
    )

    pdf.sub_heading("Install Homebrew")
    pdf.step("3", "Copy and paste this entire command into Terminal and press Enter:")
    pdf.code_block(
        '/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"'
    )
    pdf.step("4", "When asked, type your Mac password and press Enter.")
    pdf.warning_box(
        "When you type your password, you will NOT see any characters appear on screen. "
        "This is normal - just type your password and press Enter."
    )
    pdf.step("5", "Wait for the installation to finish. It may take a few minutes.")
    pdf.step("6", "IMPORTANT: After installation, Homebrew will show you two commands under "
             '"Next steps". Copy and paste each one into Terminal and press Enter. '
             "They look something like this:")
    pdf.code_block(
        'echo \'eval "$(/opt/homebrew/bin/brew shellenv)"\' >> ~/.zprofile\n'
        'eval "$(/opt/homebrew/bin/brew shellenv)"'
    )
    pdf.step("7", "Verify it worked by typing:")
    pdf.code_block("brew --version")
    pdf.body_text("You should see something like \"Homebrew 4.x.x\". If you see that, you are good!")

    # ──────────────────────────────────────────────
    # Section 4: Install Git
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("4", "Install Git")
    pdf.body_text(
        "Git tracks every change made to our code. It lets multiple people work "
        "on the same project without accidentally overwriting each other's work."
    )
    pdf.step("1", "In Terminal, type:")
    pdf.code_block("brew install git")
    pdf.step("2", "Wait for it to finish, then verify:")
    pdf.code_block("git --version")
    pdf.body_text("You should see something like \"git version 2.x.x\".")

    pdf.sub_heading("Configure Git With Your Name and Email")
    pdf.step("3", "Tell Git your name (replace with YOUR name):")
    pdf.code_block('git config --global user.name "Your Name"')
    pdf.step("4", "Tell Git your email (use the SAME email you used for GitHub):")
    pdf.code_block('git config --global user.email "your.email@example.com"')
    pdf.tip_box(
        "This name and email will appear on every code change you make, "
        "so other people know who wrote what."
    )

    # ──────────────────────────────────────────────
    # Section 5: Install Node.js
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("5", "Install Node.js")
    pdf.body_text(
        "Node.js runs the JavaScript code that powers our website (the frontend). "
        "Our project needs version 18 or newer."
    )
    pdf.step("1", "In Terminal, type:")
    pdf.code_block("brew install node")
    pdf.step("2", "Verify it installed correctly:")
    pdf.code_block("node --version")
    pdf.body_text("You should see something like \"v20.x.x\" or higher.")
    pdf.step("3", "Also verify npm (the package manager that comes with Node):")
    pdf.code_block("npm --version")
    pdf.body_text("You should see a version number like \"10.x.x\".")

    # ──────────────────────────────────────────────
    # Section 6: Install Python
    # ──────────────────────────────────────────────
    pdf.section_heading("6", "Install Python")
    pdf.body_text(
        "Python runs the backend server that processes data and powers the API. "
        "Our project needs version 3.9 or newer."
    )
    pdf.step("1", "In Terminal, type:")
    pdf.code_block("brew install python")
    pdf.step("2", "Verify it installed correctly:")
    pdf.code_block("python3 --version")
    pdf.body_text("You should see something like \"Python 3.12.x\" or higher.")
    pdf.step("3", "Also verify pip (the package manager for Python):")
    pdf.code_block("pip3 --version")

    # ──────────────────────────────────────────────
    # Section 7: Install VS Code
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("7", "Install Visual Studio Code (Code Editor)")
    pdf.body_text(
        "Visual Studio Code (VS Code) is the app where you will read and edit code. "
        "It is free, made by Microsoft, and is the most popular code editor."
    )
    pdf.step("1", "In Terminal, type:")
    pdf.code_block("brew install --cask visual-studio-code")
    pdf.step("2", "Wait for it to finish. VS Code will now be in your Applications folder.")
    pdf.step("3", 'Open VS Code from your Applications folder (or search "Visual Studio Code" in Spotlight).')

    pdf.sub_heading("Recommended VS Code Extensions")
    pdf.body_text("Once VS Code is open, install these helpful extensions:")
    pdf.step("4", "Click the Extensions icon in the left sidebar (it looks like 4 squares).")
    pdf.step("5", "Search for and install each of these:")
    pdf.bullet("Highlights syntax for different languages", bold_prefix="ESLint - ")
    pdf.bullet("Auto-formats your code to keep it tidy", bold_prefix="Prettier - ")
    pdf.bullet("Adds helpful features for working with Python", bold_prefix="Python - ")
    pdf.bullet("Helps with styling (CSS) in our project", bold_prefix="Tailwind CSS IntelliSense - ")

    pdf.tip_box(
        'To install an extension: type its name in the search bar, click on it, '
        'then click the blue "Install" button.'
    )

    # ──────────────────────────────────────────────
    # Section 8: Clone the Project
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("8", "Clone the Project from GitHub")
    pdf.body_text(
        '"Cloning" means downloading a copy of the project code from GitHub to your computer. '
        "This is a one-time step."
    )
    pdf.step("1", "In Terminal, navigate to your Documents folder:")
    pdf.code_block("cd ~/Documents")
    pdf.step("2", "Clone (download) the project:")
    pdf.code_block("git clone https://github.com/bugheadbee/Soccer-Dashboard.git")
    pdf.step("3", "Wait for the download to finish, then go into the project folder:")
    pdf.code_block('cd "Soccer Dashboard"')
    pdf.warning_box(
        "If the clone command fails with a permission error, it means your dad hasn't added you "
        "as a collaborator yet. Send him your GitHub username and wait for him to add you."
    )
    pdf.step("4", "Open the project in VS Code:")
    pdf.code_block("code .")
    pdf.body_text(
        "VS Code should open with the project files visible in the left sidebar. "
        "You can now browse the code!"
    )

    # ──────────────────────────────────────────────
    # Section 9: Set Up the Frontend
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("9", "Set Up the Frontend")
    pdf.body_text(
        "The frontend is the website part of our project - it's what you see in the browser. "
        "It is built with Next.js, React, and TypeScript."
    )
    pdf.step("1", 'In Terminal, make sure you are in the project folder, then go into the "frontend" folder:')
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"/frontend')
    pdf.step("2", "Install all the project dependencies (libraries our code needs):")
    pdf.code_block("npm install")
    pdf.body_text(
        "This will take a minute or two. You will see a progress bar. "
        "Don't worry about any yellow \"warn\" messages - those are normal."
    )
    pdf.step("3", "Set up your environment file. This file contains settings the app needs:")
    pdf.code_block("cp .env.local.example .env.local")
    pdf.warning_box(
        "The .env.local file contains secret keys for Firebase. "
        "Ask your dad for the correct values to put in this file. "
        "Never share these values with anyone or post them online."
    )
    pdf.step("4", "Start the development server to test that everything works:")
    pdf.code_block("npm run dev")
    pdf.step("5", 'Open your web browser and go to: http://localhost:3000')
    pdf.body_text(
        "You should see the Soccer Dashboard website! "
        "If you see it, the frontend is working correctly."
    )
    pdf.tip_box(
        "To stop the server, go back to Terminal and press Control + C. "
        "You will need to start it again each time you want to work on the project."
    )

    # ──────────────────────────────────────────────
    # Section 10: Set Up the Backend
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("10", "Set Up the Backend")
    pdf.body_text(
        "The backend is the server that handles data, talks to the database, and powers "
        "the AI coaching feature. It is built with Python and FastAPI."
    )
    pdf.step("1", "Open a NEW Terminal window (Command + N) and navigate to the backend folder:")
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"/backend')
    pdf.step("2", 'Create a "virtual environment" (an isolated space for Python packages):')
    pdf.code_block("python3 -m venv venv")
    pdf.step("3", "Activate the virtual environment:")
    pdf.code_block("source venv/bin/activate")
    pdf.body_text(
        'You should see "(venv)" appear at the beginning of your Terminal prompt. '
        "This means the virtual environment is active."
    )
    pdf.warning_box(
        "You need to activate the virtual environment EVERY time you open a new Terminal window "
        "to work on the backend. If you don't see \"(venv)\" in your prompt, run the "
        "\"source venv/bin/activate\" command again."
    )
    pdf.step("4", "Install all Python dependencies:")
    pdf.code_block("pip install -r requirements.txt")
    pdf.step("5", "Start the backend server:")
    pdf.code_block("python main.py")
    pdf.body_text(
        "You should see a message that the server is running at http://localhost:8000. "
        "Keep this Terminal window open while you work."
    )
    pdf.tip_box(
        "When working on the project, you typically need TWO Terminal windows open:\n"
        "  1) One running the frontend (npm run dev)\n"
        "  2) One running the backend (python main.py)"
    )

    # ──────────────────────────────────────────────
    # Section 11: Firebase
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("11", "Set Up Firebase Access")
    pdf.body_text(
        "Firebase is our cloud database and authentication system (made by Google). "
        "We use it to store match data, player info, and handle user logins."
    )

    pdf.sub_heading("A) Create a Google Account (if you don't have one)")
    pdf.step("1", "If you don't already have a Gmail / Google account, go to "
             "https://accounts.google.com and create one.")

    pdf.sub_heading("B) Get Added to the Firebase Project")
    pdf.step("2", "Tell your dad your Google/Gmail email address. He will add you to the "
             "Firebase project as an Editor so you can view and manage the database.")
    pdf.step("3", "Once added, go to https://console.firebase.google.com and sign in. "
             "You should see the Soccer Dashboard project listed.")

    pdf.sub_heading("C) Install the Firebase CLI")
    pdf.step("4", "In Terminal, install the Firebase command line tools:")
    pdf.code_block("npm install -g firebase-tools")
    pdf.step("5", "Log in to Firebase from Terminal:")
    pdf.code_block("firebase login")
    pdf.body_text(
        "A browser window will open asking you to sign in with Google. "
        "Use the same Google account your dad added to the project."
    )
    pdf.step("6", "Verify you can see the project:")
    pdf.code_block("firebase projects:list")
    pdf.body_text(
        "You should see the Soccer Dashboard project in the list. "
        "If you do, Firebase is set up correctly!"
    )

    pdf.sub_heading("D) Get the Firebase Config Values")
    pdf.step("7", "Ask your dad for the .env.local file with the Firebase configuration values. "
             "These are the NEXT_PUBLIC_FIREBASE_* values that go in your "
             "frontend/.env.local file.")
    pdf.warning_box(
        "Never commit the .env.local file to GitHub. It contains secret keys. "
        "The project is already configured to ignore this file automatically."
    )

    # ──────────────────────────────────────────────
    # Section 12: Daily Workflow
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("12", "Daily Workflow: How to Contribute")
    pdf.body_text(
        "Now that everything is installed, here is what you do each time you want "
        "to work on the project."
    )

    pdf.sub_heading("Before You Start Coding")
    pdf.step("1", "Open Terminal and go to the project folder:")
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"')
    pdf.step("2", "Get the latest code from GitHub (in case Dad made changes):")
    pdf.code_block("git pull")
    pdf.step("3", "Start the frontend (in one Terminal window):")
    pdf.code_block("cd frontend && npm run dev")
    pdf.step("4", "Start the backend (in a SECOND Terminal window):")
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"/backend\nsource venv/bin/activate\npython main.py')

    pdf.sub_heading("After You Make Changes")
    pdf.step("5", "Save your files in VS Code (Command + S).")
    pdf.step("6", "In Terminal, go to the project root and see what you changed:")
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"\ngit status')
    pdf.body_text(
        "This shows all the files you modified. Red files are changed but not yet staged."
    )
    pdf.step("7", "Add your changes (replace filename.tsx with the actual file you changed):")
    pdf.code_block("git add frontend/src/pages/filename.tsx")
    pdf.body_text("Or, to add ALL your changes at once:")
    pdf.code_block("git add .")
    pdf.step("8", 'Create a commit (a save point) with a short description of what you did:')
    pdf.code_block('git commit -m "Add player stats chart to dashboard"')
    pdf.step("9", "Push your changes to GitHub so Dad can see them:")
    pdf.code_block("git push")

    pdf.tip_box(
        "Write clear commit messages that describe WHAT you changed. Good examples:\n"
        '  "Fix header alignment on mobile"\n'
        '  "Add filter dropdown to matches page"\n'
        '  "Update player card colors"'
    )

    # ──────────────────────────────────────────────
    # Section 13: Git Cheat Sheet
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("13", "Common Git Commands Cheat Sheet")
    pdf.body_text("Here are the Git commands you will use most often:")
    pdf.ln(2)

    commands = [
        ("git pull", "Download the latest changes from GitHub"),
        ("git status", "See which files you have changed"),
        ("git add .", "Stage all your changes for commit"),
        ("git add <file>", "Stage a specific file for commit"),
        ('git commit -m "message"', "Save your staged changes with a description"),
        ("git push", "Upload your commits to GitHub"),
        ("git log --oneline -10", "See the last 10 commits"),
        ("git diff", "See exactly what changed in your files"),
        ("git branch", "See which branch you are on"),
        ("git checkout -b my-feature", "Create a new branch for a feature"),
        ("git checkout main", "Switch back to the main branch"),
    ]

    pdf.set_font("Courier", "B", 9)
    pdf.set_fill_color(240, 240, 240)
    for cmd, desc in commands:
        y = pdf.get_y()
        if y > 260:
            pdf.add_page()
        pdf.set_fill_color(240, 240, 240)
        pdf.set_font("Courier", "", 9)
        pdf.set_text_color(30, 30, 30)
        pdf.set_x(12)
        pdf.cell(80, 7, cmd, fill=True, new_x="END")
        pdf.set_font("Helvetica", "", 9)
        pdf.set_text_color(80, 80, 80)
        pdf.cell(0, 7, "  " + desc, new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    # ──────────────────────────────────────────────
    # Section 14: Troubleshooting
    # ──────────────────────────────────────────────
    pdf.add_page()
    pdf.section_heading("14", "Troubleshooting")
    pdf.body_text("Here are solutions to common problems you might run into:")

    pdf.sub_heading('"command not found: brew"')
    pdf.body_text(
        "This means Homebrew's PATH was not set up. Run these two commands:"
    )
    pdf.code_block(
        'echo \'eval "$(/opt/homebrew/bin/brew shellenv)"\' >> ~/.zprofile\n'
        'eval "$(/opt/homebrew/bin/brew shellenv)"'
    )

    pdf.sub_heading('"command not found: node" or "command not found: npm"')
    pdf.body_text("Try closing Terminal completely and reopening it. If that doesn't work, reinstall:")
    pdf.code_block("brew install node")

    pdf.sub_heading('"permission denied" when cloning the repo')
    pdf.body_text(
        "Your dad needs to add your GitHub username as a collaborator. "
        "Go to GitHub > Settings > Collaborators on the repository."
    )

    pdf.sub_heading('"npm install" shows errors')
    pdf.body_text(
        "Try deleting the node_modules folder and reinstalling:"
    )
    pdf.code_block("cd frontend\nrm -rf node_modules\nnpm install")

    pdf.sub_heading('"(venv)" is not showing in my Terminal prompt')
    pdf.body_text("You need to activate the virtual environment:")
    pdf.code_block('cd ~/Documents/"Soccer Dashboard"/backend\nsource venv/bin/activate')

    pdf.sub_heading('"git push" is rejected')
    pdf.body_text(
        "This usually means someone else pushed changes. Pull first, then push:"
    )
    pdf.code_block("git pull --rebase\ngit push")

    pdf.sub_heading("The website shows a blank page or errors")
    pdf.body_text("Make sure both servers are running:")
    pdf.bullet("Frontend: npm run dev (in the frontend folder)")
    pdf.bullet("Backend: python main.py (in the backend folder, with venv activated)")
    pdf.body_text("Also check that your .env.local file has the correct Firebase values.")

    pdf.sub_heading("When All Else Fails")
    pdf.body_text(
        "Don't panic! Just ask your dad for help, or check the project README on GitHub. "
        "You can also try restarting Terminal and running the commands again."
    )

    # ── Output ──
    output_path = "/Users/yuimac/Documents/Soccer Dashboard/docs/Soccer_Dashboard_Setup_Guide.pdf"
    pdf.output(output_path)
    print(f"PDF saved to: {output_path}")


if __name__ == "__main__":
    build_pdf()
