import type { Metadata } from "next";
import NewPromoClient from "./new-promo-client";

export const metadata: Metadata = {
    title: "Nouvelle Promotion",
};

export default function NewPromoPage() {
    return <NewPromoClient />;
}