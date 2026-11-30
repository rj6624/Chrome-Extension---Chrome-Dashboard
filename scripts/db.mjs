import { MongoClient, ObjectId } from "mongodb";
const command = process.argv[2],
  uri = process.env.MONGODB_URI,
  database = process.env.MONGODB_DATABASE;
if (!uri || !database)
  throw Error(
    "Configure the database URI and name before running this command.",
  );
const c = new MongoClient(uri, {
  maxPoolSize: 2,
  serverSelectionTimeoutMS: 5000,
});
try {
  await c.connect();
  const db = c.db(database);
  if (command === "indexes") {
    const unique = { unique: true },
      ttl = { expireAfterSeconds: 0 };
    const definitions = {
      usageEvents: [
        [{ expiresAt: 1 }, ttl],
        [{ user: 1, at: 1 }, {}],
      ],
      users: [[{ email: 1 }, unique]],
      sessions: [
        [{ sessionToken: 1 }, unique],
        [{ expires: 1 }, ttl],
      ],
      verification_tokens: [
        [{ identifier: 1, token: 1 }, unique],
        [{ expires: 1 }, ttl],
      ],
      accounts: [[{ provider: 1, providerAccountId: 1 }, unique]],
      installations: [
        [{ expiresAt: 1 }, ttl],
        [{ user: 1 }, {}],
      ],
      trials: [[{ activatedAt: 1 }, {}]],
      extensionSessions: [
        [{ refreshHash: 1 }, unique],
        [{ accessHash: 1 }, unique],
        [{ user: 1, expiresAt: 1 }, {}],
        [{ expiresAt: 1 }, ttl],
      ],
      authorizationCodes: [[{ expiresAt: 1 }, ttl]],
      subscriptions: [[{ user: 1, createdAt: -1 }, {}]],
      periods: [
        [{ user: 1, endsAt: -1 }, {}],
        [{ subscriptionId: 1 }, {}],
      ],
      billingOperations: [[{ operation: 1 }, unique]],
      webhookEvents: [[{ status: 1, receivedAt: 1 }, {}]],
      abuseCounters: [[{ expiresAt: 1 }, ttl]],
      auditEvents: [[{ expiresAt: 1 }, ttl]],
    };
    for (const [name, defs] of Object.entries(definitions))
      for (const [keys, options] of defs)
        await db.collection(name).createIndex(keys, options);
    console.log("Indexes ready. Built-in _id indexes enforce record identity.");
  } else if (command === "metrics") {
    const from = new Date(process.argv[3] ?? Date.now() - 30 * 86400000),
      to = new Date(process.argv[4] ?? Date.now());
    if (!(from < to)) throw Error("Provide valid ISO start and end dates.");
    const excluded = (process.env.METRICS_EXCLUDED_USER_IDS ?? "")
      .split(",")
      .filter(Boolean);
    const activated = await db
        .collection("trials")
        .find({
          test: false,
          _id: { $nin: excluded },
          activatedAt: { $gte: from, $lt: to },
        })
        .project({ _id: 1 })
        .toArray(),
      ids = activated.map((x) => x._id);
    const pay = db.collection("periods"),
      cohort = await pay.distinct("user", {
        user: { $in: ids },
        mode: "live",
        recordedAt: { $lt: to },
      }),
      active = await pay.distinct("user", {
        mode: "live",
        user: { $nin: excluded },
        held: false,
        startsAt: { $lte: +to },
        endsAt: { $gt: +to },
      }),
      all = await pay
        .find({
          mode: "live",
          user: { $nin: excluded },
          recordedAt: { $lt: to },
        })
        .sort({ startsAt: 1 })
        .toArray(),
      seen = new Set();
    let renewals = 0;
    for (const p of all) {
      if (seen.has(p.subscriptionId) && p.recordedAt >= from) renewals++;
      seen.add(p.subscriptionId);
    }
    const cancellations = await db
        .collection("subscriptions")
        .countDocuments({
          mode: "live",
          user: { $nin: excluded },
          cancelledAt: { $gte: from, $lt: to },
        }),
      failures = await db
        .collection("webhookEvents")
        .countDocuments({
          mode: "live",
          user: { $exists: true, $nin: excluded },
          event: "payment.failed",
          status: "done",
          receivedAt: { $gte: from, $lt: to },
        });
    console.log(
      JSON.stringify(
        {
          from,
          to,
          activatedTrials: ids.length,
          registeredProfiles: await db
            .collection("installations")
            .countDocuments({
              firstSeenAt: { $gte: from, $lt: to },
              user: { $nin: excluded },
            }),
          consentedMeaningfulUsers: (
            await db
              .collection("usageEvents")
              .distinct("user", {
                user: { $in: ids },
                at: { $gte: from, $lt: to },
                event: {
                  $in: [
                    "first_bookmark_saved",
                    "search_used",
                    "project_launched",
                  ],
                },
              })
          ).length,
          checkoutAccounts: (
            await db
              .collection("subscriptions")
              .distinct("user", {
                user: { $in: ids },
                mode: "live",
                createdAt: { $lt: to },
              })
          ).length,
          convertedUsers: cohort.length,
          conversion: ids.length ? cohort.length / ids.length : null,
          activeAccounts: active.length,
          mrrUSD: active.length,
          renewalPayments: renewals,
          cancellations,
          paymentFailureEvents: failures,
        },
        null,
        2,
      ),
    );
  } else if (command === "erase-account") {
    const user = process.argv[3];
    if (!ObjectId.isValid(user) || process.argv[4] !== "--billing-closed")
      throw Error(
        "Provide the reviewed account ID and --billing-closed after checking the merchant dashboard.",
      );
    const request = await db
      .collection("deletionRequests")
      .findOne({ _id: user });
    if (
      !request ||
      request.status !== "awaiting billing closure and erasure review"
    )
      throw Error("A reviewed deletion request is required.");
    if (
      (await db
        .collection("subscriptions")
        .countDocuments({
          user,
          status: { $nin: ["cancelled", "completed", "expired"] },
        })) ||
      (await db
        .collection("billingOperations")
        .countDocuments({ _id: user, status: "creating" }))
    )
      throw Error("Reconcile subscriptions and pending operations first.");
    const session = c.startSession();
    try {
      await session.withTransaction(async () => {
        const opt = { session },
          id = new ObjectId(user),
          account = await db.collection("users").findOne({ _id: id }, opt);
        if (account?.email)
          await db
            .collection("verification_tokens")
            .deleteMany({ identifier: account.email }, opt);
        for (const k of ["accounts", "sessions"])
          await db.collection(k).deleteMany({ userId: id }, opt);
        for (const k of [
          "installations",
          "authorizationCodes",
          "extensionSessions",
          "usageEvents",
        ])
          await db.collection(k).deleteMany({ user }, opt);
        for (const k of [
          "trials",
          "billingOperations",
          "accountLocks",
          "deletionRequests",
        ])
          await db.collection(k).deleteOne({ _id: user }, opt);
        await db.collection("users").deleteOne({ _id: id }, opt);
      });
    } finally {
      await session.endSession();
    }
    console.log(
      "Identity and access records removed. Apply the approved financial retention policy to commercial records.",
    );
  } else throw Error("Use indexes, metrics, or erase-account.");
} finally {
  await c.close();
}
