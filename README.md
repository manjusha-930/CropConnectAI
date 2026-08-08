# Crop Connect AI

Crop Connect AI is a comprehensive web platform designed to bridge the gap between farmers and buyers. With built-in AI predictive capabilities and an integrated marketplace, the platform empowers agricultural workers to make smarter decisions, optimize their yields, and connect directly with the right buyers seamlessly.

## Features

- **Farmer Dashboard**: A dedicated space for farmers to manage their crops, view market trends, and oversee listings.
- **Buyer Marketplace**: A robust marketplace tailored for buyers to browse available crops, connect with farmers, and conduct purchases.
- **AI Crop Prediction**: Utilizing advanced AI-driven analytics to offer insights on crop yields, optimal planting times, and best agricultural practices.
- **Admin Dashboard**: A comprehensive moderation and system management interface for platform administrators.
- **Secure Authentication**: Safe and structured login / sign-up flows specific to user roles (Farmers, Buyers, Admins).

## Tech Stack

- **Frontend Framework**: React 18 powered by Vite
- **Routing**: React Router DOM
- **UI & Styling**: Tailwind CSS combined with Shadcn UI Components
- **Data Fetching & State**: TanStack React Query
- **Backend Services**: Supabase (Database, Authentication, Storage)
- **Language**: TypeScript

## Getting Started

### Prerequisites

Ensure you have the following installed to run the project locally:
- Node.js (v18 or higher recommended)
- `npm` or `yarn`

### Installation

1. **Clone the repository:**
   ```bash
   git clone <repository_url>
   cd crop-connect-ai-main
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   Create a `.env` file in the root directory and configure your Supabase (and any other) keys:
   ```env
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```

5. **Open your browser:**
   Navigate to `http://localhost:8080` (or the specific port output by Vite in your terminal) to experience the application.

## Project Structure

- `src/pages/` - Contains the primary application views (LandingPage, AuthPage, Dashboards, etc.)
- `src/components/` - Includes reusable UI components (from Shadcn UI / radix-ui).
- `src/hooks/` - Custom React hooks.
- `src/lib/` - Utility functions, helper files, and configurations.
- `supabase/` - Supabase configurations.

## Available Scripts

- `npm run dev` - Starts the Vite development server.
- `npm run build` - Builds the application for production deployment.
- `npm run lint` - Runs ESLint to find and fix code style issues.
- `npm run preview` - Boots up a local web server to preview the production build.
- `npm run test` - Runs the test suite using Vitest.
