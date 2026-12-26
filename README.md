# JOYN – Business Management Application

## About JOYN

JOYN is a web-based business management application designed to help businesses manage their daily business operations through a single platform.

The application provides different modules to manage business activities, transactions, inventory and business information.

## Key Modules

The JOYN application includes the following modules:

- **Dashboard:** Overview of business activities and analytics.
- **Items:** Manage products, item details and inventory.
- **Parties:** Manage customers and suppliers.
- **Sales:** Manage sales transactions.
- **Purchase:** Manage purchase transactions.
- **Payments:** Manage payment records.
- **Reports:** View business reports and transaction details.
- **Business Profile:** Manage business information and profile details.

## Repository Overview

This repository contains the frontend code of the JOYN Web Application.

It includes the user interface, page layouts, styling and JavaScript functionality used to interact with the backend APIs.

## Technology Stack

The frontend application is developed using:

- HTML5
- CSS3
- JavaScript
- REST API Integration

## Prerequisites

Before starting development, make sure you have the following installed:

- Git
- Visual Studio Code
- A modern web browser
- Live Server extension for local development

## Getting Started

## Git Workflow

Follow the steps below to maintain a consistent development workflow across the JOYN team.

| Step | Stage | Command / Action (Purpose) | Expected Result |
|---|---|---|---|
| 1 | Clone Repository | `git clone https://github.com/JoynOnline/joyn_web_app.git` (Downloads the company repository to your computer) | A local project folder is created. |
| 2 | Open Project Folder | `cd <project-folder>` (Opens the cloned project folder in the terminal) | Terminal is inside the project folder. |
| 3 | Open Code in VS Code | `code .` (Opens the current folder in VS Code) | Project opens in VS Code. |
| 4 | Check Remote | `git remote -v` (Checks which GitHub repository is connected) | The company's original repository appears as `origin`. |
| 5 | Fetch Latest Branches | `git fetch origin` (Fetches the latest branch information from GitHub) | Local remote-tracking references are updated. |
| 6 | Check Status | `git status` (Checks the current branch and local changes) | You can see the active branch and working-tree status. |
| 7 | Switch to UAT | `git switch UAT` (Moves to the UAT branch) | The active branch is UAT. |
| 8 | Update UAT | `git pull origin UAT` (Gets the latest code from the company repository) | Your local UAT branch is up to date. |
| 9 | Create a Work Branch | `git switch -c bugfix/issue-name` (Creates a separate bug-fix branch from UAT) | You are working on your own branch; UAT remains unchanged. |
| 10 | Make Code Changes | Make the required code changes in VS Code (Implements the assigned bug fix or feature) | The required project files are updated locally. |
| 11 | Review Changed Files | `git status` (Checks which files were changed) | Confirm that only the intended files are listed. |
| 12 | Test Changes | Run relevant local checks / test the feature (Verifies that the change works) | The change is ready to be staged. |
| 13 | Stage Changes | `git add <file-name>` or `git add .` (Stages selected files or all intended changes) | The intended changes are staged. |
| 14 | Commit Changes | `git commit -m "Describe your change"` (Saves staged changes with a clear message) | A new commit is created locally. |
| 15 | Push Branch | `git push -u origin bugfix/issue-name` (Uploads your branch and sets its tracking connection) | Your work branch appears in the company GitHub repository. |
| 16 | Create Pull Request | GitHub → Pull Requests → New Pull Request (Base: UAT, Compare: bugfix/issue-name; add a title and description) | A Pull Request is created for code review. |
| 17 | Update an Existing PR | `git add <file-name>` → `git commit -m "Follow-up fix"` → `git push` (Sends additional fixes to the same PR) | The existing open PR is updated automatically. |
| 18 | After PR is Merged | `git switch UAT` → `git pull origin UAT` (Updates your local UAT branch with the merged code) | Your local UAT branch contains the merged changes. |
