/* Seed data only: fills the news and playlists tables once, when they are first created.
   Editing this file does nothing to the live site; staff edit the archive at /admin/archive. */

export const news = [
  {
    title: "The Mixing Club and Studio Is One of Colby’s Best-Kept Secrets",
    source: "Colby Echo",
    author: "William Maasbach",
    date: '2026-10-22',
    link: "https://colbyecho.news/2026/10/22/the-mixing-club-and-studio-is-one-of-colbys-best-kept-secrets/",
    summary: "Colby’s Mixing Club and the recording studio in the basement of the Gordon Center give any student a way into music production, whether they’re a complete beginner or already releasing albums. Once open only to trained students, the studio is now available to anyone who books a two-to-four-hour session through QR codes on posters around campus. Each session is supervised by a paid student manager who was trained in a JanPlan course and brings their own genre specialty, and the managers are trained in Pro Tools, Ableton and Logic. Beyond studio time, the club meets every Monday at 4:30 p.m., when audio engineering instructor Alex Fulton leads the group in breaking down a popular song to learn techniques like reverb and chord changes. As club member Rafi Aronson ‘27 puts it, the studio has become a hub where student artists learn from each other, and the writer encourages all Colby students to try a session, with no judgment involved.",
  },
  {
    title: "Bringing Songs to Life in Colby’s New Mixdown Studio",
    source: "Colby News",
    author: "Abigail Curtis",
    date: '2025-02-14',
    link: "https://news.colby.edu/story/bringing-songs-to-life-in-colbys-new-mixdown-studio/",
    summary: "During Jan Plan, Colby students in the new Music Production course wrote, performed, engineered and recorded original songs in the Mixdown Studio, the state-of-the-art studio on the lower level of the Gordon Center for Creative and Performing Arts. The course filled within three hours of opening for registration. It is taught by Alex Fulton, a Waterville-based sound engineer and producer who runs Fulton Street Media Group, works as the studio’s “mixmaster,” and believes music education should be accessible to everyone. Fulton also started a studio manager program to train students to engineer each other’s projects. Over the month, students from majors like biology, computer science and psychology learned Pro Tools, worked through late-night troubleshooting sessions and began to think like real engineers. One group, led by singer-songwriter Cecilia Treadwell ‘26 with first-year Zoe Paley ‘28 engineering, recorded “Wildest Haze,” a bluesy love song Treadwell had written. For students like Treadwell, the course didn’t feel like homework: it was a collaborative, creative outlet and a reminder to make time for what they love.",
  },
];

// oldest first: the newest playlist gets the highest id and shows at the top
export const playlists = [
  {
    title: "JanPlan 2026",
    embed: "https://samply.app/embed/25f7c329-a48d-4a69-8dd9-2d870ac11fc4",
    link: "https://samply.app/p/25f7c329-a48d-4a69-8dd9-2d870ac11fc4?si=k3euYFRVqnZafBWdmMda6cbr3862",
  },
  {
    title: "Studio Spring 2026",
    embed: "https://samply.app/embed/ab67607a-3310-468e-8e69-ed565f0a5173",
    link: "https://samply.app/p/ab67607a-3310-468e-8e69-ed565f0a5173?si=k3euYFRVqnZafBWdmMda6cbr3862",
  },
  {
    title: "Studio Fall 2026",
    embed: "https://samply.app/embed/apZcywnKhZEedgZCcBVP",
    link: "https://samply.app/p/apZcywnKhZEedgZCcBVP?si=k3euYFRVqnZafBWdmMda6cbr3862",
  },
];
