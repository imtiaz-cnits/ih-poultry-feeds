import type { Metadata } from "next";
import SignupForm from "./signup-form";

export const metadata: Metadata = {
  title: "User Registration | IH Poultry Feeds (মেসার্স ইমাম হাসমী)",
  description: "Create an account for IH Poultry Feeds Management System",
  robots: {
    index: false,
    follow: false,
  },
};

export default function SignupPage() {
  return <SignupForm />;
}
