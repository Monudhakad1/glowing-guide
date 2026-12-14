export const metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  const contact = process.env.CONTACT_EMAIL || "the account owner";
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10 text-sm leading-6">
      <h1 className="text-2xl font-semibold">Privacy Policy</h1>
      <p>
        This is a private tool used by a single Instagram account owner to automatically reply to comments on their own
        posts. It uses only the official Instagram API.
      </p>
      <h2 className="pt-2 font-semibold">What we store</h2>
      <p>
        When you comment on our posts we store your Instagram username, Instagram-scoped user ID, the comment text,
        and whether we sent you a direct message and whether you opened the link. We do not sell or share this data.
      </p>
      <h2 className="pt-2 font-semibold">Why</h2>
      <p>To send you the information you requested by commenting, and to count how many people used it.</p>
      <h2 id="deletion" className="pt-2 font-semibold">
        Data deletion
      </h2>
      <p>
        To delete your data, send a message to our Instagram account or email {contact} with your username. We delete
        it within 7 days. Comment records are also removed automatically after 12 months.
      </p>
    </main>
  );
}
