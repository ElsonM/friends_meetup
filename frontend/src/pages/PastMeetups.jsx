import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, API } from "../lib/api";
import { Images, MapPin, Camera } from "lucide-react";

export default function PastMeetups() {
  const [meetups, setMeetups] = useState(null);

  useEffect(() => {
    api.get("/meetups/past-with-photos").then((r) => setMeetups(r.data)).catch(() => setMeetups([]));
  }, []);

  if (meetups === null) return <div className="brutal-card p-6 font-heading">Loading…</div>;

  return (
    <div className="space-y-6" data-testid="past-meetups-page">
      <div className="brutal-card p-6 sm:p-8 bg-[#FCE4EC]">
        <div className="flex items-center gap-3 flex-wrap">
          <Images size={28} strokeWidth={2.5} />
          <div>
            <h1 className="font-heading text-3xl font-bold">Memories</h1>
            <p className="text-[#4B5563]">A scrapbook of past hangouts with photos from the crew.</p>
          </div>
        </div>
      </div>

      {meetups.length === 0 ? (
        <div className="brutal-card p-10 text-center">
          <Camera size={40} strokeWidth={2.5} className="mx-auto mb-3" />
          <div className="font-heading font-bold text-xl">No memories yet</div>
          <div className="text-sm text-[#4B5563] mt-1 max-w-md mx-auto">
            Upload photos on any meetup page and they'll show up here as a keepsake.
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {meetups.map((m) => (
            <section key={m.id} data-testid={`past-meetup-${m.id}`}>
              <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
                <div>
                  <Link to={`/meetups/${m.id}`} className="font-heading text-xl font-bold underline">
                    {m.title}
                  </Link>
                  <div className="text-sm text-[#4B5563] flex items-center gap-3 mt-1 flex-wrap">
                    <span className="flex items-center gap-1"><MapPin size={14} strokeWidth={2.5} /> {m.place}</span>
                    {m.scheduled_at && (
                      <span>{new Date(m.scheduled_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}</span>
                    )}
                  </div>
                </div>
                <span className="brutal-pill bg-[#FFD93D]">{m.photo_count} photos</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {m.photos.slice(0, 8).map((p) => (
                  <Link
                    key={p.id}
                    to={`/meetups/${m.id}`}
                    className="brutal-card overflow-hidden aspect-square bg-white"
                    data-testid={`past-thumb-${p.id}`}
                  >
                    <img
                      src={`${API}/photos/${p.id}/download`}
                      alt={p.caption || "memory"}
                      loading="lazy"
                      className="w-full h-full object-cover"
                    />
                  </Link>
                ))}
                {m.photo_count > 8 && (
                  <Link to={`/meetups/${m.id}`} className="brutal-card aspect-square flex items-center justify-center bg-[#FFF3C7] font-heading font-bold">
                    +{m.photo_count - 8} more
                  </Link>
                )}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
