import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SUPPORTED_LOCALES } from "@ifind/shared";
import { useMobileAuth } from "../auth/AuthContext";
import { useLocale } from "../i18n/LocaleContext";
import {
  attachReportImage,
  confirmHandoverReceipt,
  confirmHandoverRelease,
  createConversation,
  createReport,
  fetchCampuses,
  fetchCategories,
  fetchConversationMessages,
  fetchConversations,
  fetchMyClaims,
  fetchMyHandovers,
  fetchNotifications,
  fetchPublicReports,
  fetchReportMatches,
  fetchUploadSignature,
  loginUser,
  markAllNotificationsRead,
  markConversationRead,
  markNotificationRead,
  registerUser,
  resendEmailVerification,
  sendConversationMessage,
  submitClaim,
  submitVerificationApplication,
  updateMyProfile,
  verifyEmailToken,
  type MobileCampus,
  type MobileCategory,
  type MobileClaim,
  type MobileConversation,
  type MobileHandover,
  type MobileMatchSuggestion,
  type MobileMessage,
  type MobileNotification,
  type MobileReport,
} from "../services/api";
import { pickItemImage, type SelectedMedia } from "../services/mediaPicker";
import { mobileTheme } from "../theme";
import { MobileButton, MobileCard, MobileLoadingState, MobileStatusBadge } from "../components/ui/MobilePrimitives";

const { colors, spacing, radii } = mobileTheme;

export function DashboardScreen() {
  const { t } = useLocale();
  const { accessToken, profile } = useMobileAuth();
  const [claims, setClaims] = useState<MobileClaim[]>([]);
  const [handovers, setHandovers] = useState<MobileHandover[]>([]);
  const [notifications, setNotifications] = useState<MobileNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [cRes, hRes, nRes] = await Promise.all([
        fetchMyClaims(accessToken),
        fetchMyHandovers(accessToken),
        fetchNotifications(accessToken),
      ]);
      setClaims(cRes.items);
      setHandovers(hRes);
      setNotifications(nRes.items);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setLoading(false);
    }
  }, [accessToken, t]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <View style={styles.heroCard}>
        <View style={styles.heroBadge}>
          <Text style={styles.heroBadgeText}>{t("app.institution")}</Text>
        </View>
        <Text style={styles.heroHeading}>{t("nav.dashboard")}</Text>
        <Text style={styles.heroBody}>
          {profile ? `Signed in as ${profile.full_name} (${profile.eligibility_status})` : t("rule.noSms")}
        </Text>
      </View>

      {!accessToken ? (
        <MobileCard>
          <Text style={styles.subheading}>Sign in on the Profile tab to view claims, handovers, and notifications.</Text>
        </MobileCard>
      ) : (
        <>
          {loading && <MobileLoadingState message={t("state.loading")} />}
          {error && <Text style={styles.errorText}>{error}</Text>}

          <MobileCard>
            <View style={styles.rowBetween}>
              <Text style={styles.subheading}>Notifications ({unreadCount} unread)</Text>
              {unreadCount > 0 && (
                <MobileButton
                  label="Mark All Read"
                  variant="secondary"
                  onPress={() => void markAllNotificationsRead(accessToken).then(() => loadDashboard())}
                />
              )}
            </View>
            {notifications.length === 0 ? (
              <Text style={styles.muted}>{t("state.empty")}</Text>
            ) : (
              notifications.slice(0, 6).map((n) => (
                <View key={n.id} style={styles.itemBox}>
                  <Text style={styles.itemTitle}>{n.title}</Text>
                  <Text style={styles.body}>{n.body}</Text>
                  {!n.read_at && (
                    <View style={styles.mtSm}>
                      <MobileButton
                        label="Mark Read"
                        variant="secondary"
                        onPress={() => void markNotificationRead(accessToken, n.id).then(() => loadDashboard())}
                      />
                    </View>
                  )}
                </View>
              ))
            )}
          </MobileCard>

          <MobileCard>
            <Text style={styles.subheading}>My Claims ({claims.length})</Text>
            {claims.length === 0 ? (
              <Text style={styles.muted}>{t("state.empty")}</Text>
            ) : (
              claims.map((c) => (
                <View key={c.id} style={styles.itemBox}>
                  <MobileStatusBadge label={c.status} />
                  <Text style={styles.body}>Report: {c.report_id}</Text>
                </View>
              ))
            )}
          </MobileCard>

          <MobileCard>
            <Text style={styles.subheading}>My Handovers ({handovers.length})</Text>
            {handovers.length === 0 ? (
              <Text style={styles.muted}>{t("state.empty")}</Text>
            ) : (
              handovers.map((h) => (
                <View key={h.id} style={styles.itemBox}>
                  <MobileStatusBadge label={`${h.pathway} • ${h.status}`} />
                  {h.receipt_number && <Text style={styles.body}>Receipt: {h.receipt_number}</Text>}
                  {h.status !== "completed" && h.status !== "cancelled" && (
                    <View style={styles.localeRow}>
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label="Confirm Release"
                          onPress={() => void confirmHandoverRelease(accessToken, h.id).then(() => loadDashboard())}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <MobileButton
                          label="Confirm Receipt"
                          variant="secondary"
                          onPress={() => void confirmHandoverReceipt(accessToken, h.id).then(() => loadDashboard())}
                        />
                      </View>
                    </View>
                  )}
                </View>
              ))
            )}
          </MobileCard>
        </>
      )}
    </ScrollView>
  );
}

export function SearchScreen() {
  const { t } = useLocale();
  const { accessToken } = useMobileAuth();
  const [reports, setReports] = useState<MobileReport[]>([]);
  const [filterType, setFilterType] = useState<"all" | "lost" | "found">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MobileReport | null>(null);
  const [matches, setMatches] = useState<MobileMatchSuggestion[]>([]);
  const [evidenceText, setEvidenceText] = useState("");
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchPublicReports({
        reportType: filterType === "all" ? undefined : filterType,
        search,
      });
      setReports(res.items);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setLoading(false);
    }
  }, [filterType, search, t]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const openDetail = async (item: MobileReport) => {
    setSelected(item);
    setActionMsg(null);
    try {
      const m = await fetchReportMatches(item.id, item.campus_id);
      setMatches(m);
    } catch {
      setMatches([]);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>{t("nav.discover")}</Text>
        <Text style={styles.body}>{t("rule.publicRedaction")}</Text>
        <TextInput
          style={styles.input}
          placeholder="Search lost or found items..."
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => void loadReports()}
        />
        <View style={styles.localeRow}>
          {(["all", "lost", "found"] as const).map((typ) => (
            <View key={typ} style={{ flex: 1 }}>
              <MobileButton
                label={typ.toUpperCase()}
                variant={filterType === typ ? "primary" : "secondary"}
                onPress={() => setFilterType(typ)}
              />
            </View>
          ))}
        </View>
      </MobileCard>

      {loading && <MobileLoadingState message={t("state.loading")} />}
      {error && <Text style={styles.errorText}>{error}</Text>}

      {selected && (
        <MobileCard>
          <View style={styles.rowBetween}>
            <Text style={styles.subheading}>{selected.title}</Text>
            <MobileButton label="Close" variant="secondary" onPress={() => setSelected(null)} />
          </View>
          <Text style={styles.body}>{selected.description}</Text>
          <Text style={styles.muted}>Location: {selected.approximate_location}</Text>
          <Text style={[styles.subheading, styles.mtSm]}>Advisory Matches ({matches.length})</Text>
          {matches.map((m) => (
            <Text key={m.id} style={styles.body}>
              • {m.matched_report_title} ({Math.round(m.combined_score * 100)}%)
            </Text>
          ))}
          {accessToken && (
            <View style={styles.mtSm}>
              <TextInput
                style={styles.input}
                placeholder="Private ownership evidence description..."
                value={evidenceText}
                onChangeText={setEvidenceText}
              />
              <View style={styles.localeRow}>
                <View style={{ flex: 1 }}>
                  <MobileButton
                    label="Submit Claim"
                    onPress={() => {
                      if (!evidenceText.trim()) return;
                      void submitClaim(accessToken, selected.id, [
                        { evidence_type: "description", description: evidenceText.trim() },
                      ])
                        .then(() => {
                          setEvidenceText("");
                          setActionMsg("Private claim submitted.");
                        })
                        .catch((err: unknown) =>
                          setActionMsg(err instanceof Error ? err.message : "Claim failed")
                        );
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <MobileButton
                    label="Message"
                    variant="secondary"
                    onPress={() => {
                      void createConversation(accessToken, selected.id)
                        .then(() => setActionMsg("Conversation started in Messages tab."))
                        .catch((err: unknown) =>
                          setActionMsg(err instanceof Error ? err.message : "Message failed")
                        );
                    }}
                  />
                </View>
              </View>
            </View>
          )}
          {actionMsg && <Text style={[styles.body, styles.mtSm]}>{actionMsg}</Text>}
        </MobileCard>
      )}

      {reports.length === 0 && !loading ? (
        <MobileCard>
          <Text style={styles.muted}>{t("state.empty")}</Text>
        </MobileCard>
      ) : (
        reports.map((item) => (
          <MobileCard key={item.id}>
            <MobileStatusBadge label={`${item.report_type.toUpperCase()} • ${item.listing_status}`} />
            <Text style={styles.subheading}>{item.title}</Text>
            <Text style={styles.body}>{item.description}</Text>
            <Text style={styles.muted}>{item.approximate_location}</Text>
            <View style={styles.mtSm}>
              <MobileButton label="View Details & Matches" variant="secondary" onPress={() => void openDetail(item)} />
            </View>
          </MobileCard>
        ))
      )}
    </ScrollView>
  );
}

export function ReportScreen() {
  const { t, locale } = useLocale();
  const { accessToken, profile } = useMobileAuth();
  const [campuses, setCampuses] = useState<MobileCampus[]>([]);
  const [categories, setCategories] = useState<MobileCategory[]>([]);
  const [campusId, setCampusId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [reportType, setReportType] = useState<"lost" | "found">("lost");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [media, setMedia] = useState<SelectedMedia | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchCampuses(), fetchCategories()])
      .then(([cs, cats]) => {
        setCampuses(cs);
        setCategories(cats);
        if (cs.length > 0) setCampusId((p) => p || profile?.primary_campus_id || cs[0].id);
        if (cats.length > 0) setCategoryId((p) => p || cats[0].id);
      })
      .catch(() => undefined);
  }, [profile?.primary_campus_id]);

  const handlePick = async (source: "camera" | "gallery") => {
    setError(null);
    try {
      const picked = await pickItemImage(source);
      if (picked) setMedia(picked);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Media permission denied.");
    }
  };

  const handleSubmit = async () => {
    if (!accessToken || !campusId || !categoryId) return;
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const created = await createReport(accessToken, {
        campus_id: campusId,
        report_type: reportType,
        category_id: categoryId,
        title: title.trim(),
        description: description.trim(),
        approximate_location: location.trim(),
        event_date: new Date().toISOString(),
      });
      if (media) {
        const sig = await fetchUploadSignature(accessToken);
        if (sig.configured && sig.cloud_name && sig.api_key && sig.signature) {
          const form = new FormData();
          form.append("file", {
            uri: media.uri,
            type: media.mimeType,
            name: "report-photo.jpg",
          } as unknown as Blob);
          form.append("api_key", sig.api_key);
          form.append("timestamp", String(sig.timestamp));
          form.append("signature", sig.signature);
          form.append("folder", sig.folder);
          const upRes = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloud_name}/image/upload`, {
            method: "POST",
            body: form,
          });
          const upData = (await upRes.json()) as { secure_url?: string };
          if (upRes.ok && upData.secure_url) {
            await attachReportImage(accessToken, created.id, {
              cloudinary_public_id: `ifind/mobile/${created.id}-0`,
              image_url: upData.secure_url,
              mime_type: media.mimeType,
              file_size_bytes: 102400,
            });
          }
        }
      }
      setTitle("");
      setDescription("");
      setLocation("");
      setMedia(null);
      setStatusMsg(`Report submitted (${created.id}).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>{t("nav.report")}</Text>
        {!accessToken ? (
          <Text style={styles.body}>Sign in on the Profile tab to submit lost or found reports.</Text>
        ) : (
          <View style={styles.mtSm}>
            <View style={styles.localeRow}>
              {(["lost", "found"] as const).map((typ) => (
                <View key={typ} style={{ flex: 1 }}>
                  <MobileButton
                    label={typ.toUpperCase()}
                    variant={reportType === typ ? "primary" : "secondary"}
                    onPress={() => setReportType(typ)}
                  />
                </View>
              ))}
            </View>
            {campuses.length > 0 && (
              <Text style={styles.muted}>
                Campus: {campuses.find((c) => c.id === campusId)?.name ?? campuses[0].name}
              </Text>
            )}
            {categories.length > 0 && (
              <View style={styles.mtSm}>
                <Text style={styles.muted}>Category:</Text>
                <View style={styles.localeRow}>
                  {categories.slice(0, 3).map((cat) => {
                    const label = locale === "rw" ? cat.name_rw : locale === "fr" ? cat.name_fr : cat.name_en;
                    return (
                      <View key={cat.id} style={{ flex: 1 }}>
                        <MobileButton
                          label={label.split(" ")[0]}
                          variant={categoryId === cat.id ? "primary" : "secondary"}
                          onPress={() => setCategoryId(cat.id)}
                        />
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            <TextInput style={styles.input} placeholder="Item title" value={title} onChangeText={setTitle} />
            <TextInput
              style={styles.input}
              placeholder="Public description (avoid private serials)"
              value={description}
              onChangeText={setDescription}
              multiline
            />
            <TextInput
              style={styles.input}
              placeholder="Approximate campus location"
              value={location}
              onChangeText={setLocation}
            />
            <View style={styles.localeRow}>
              <View style={{ flex: 1 }}>
                <MobileButton label="Camera" variant="secondary" onPress={() => void handlePick("camera")} />
              </View>
              <View style={{ flex: 1 }}>
                <MobileButton label="Gallery" variant="secondary" onPress={() => void handlePick("gallery")} />
              </View>
            </View>
            {media && <Text style={styles.muted}>Photo ready: {media.mimeType}</Text>}
            {error && <Text style={styles.errorText}>{error}</Text>}
            {statusMsg && <Text style={styles.successText}>{statusMsg}</Text>}
            <View style={styles.mtSm}>
              <MobileButton
                label={busy ? "Submitting..." : "Submit Report"}
                disabled={busy || !title.trim() || !description.trim() || !location.trim()}
                onPress={() => void handleSubmit()}
              />
            </View>
          </View>
        )}
      </MobileCard>
    </ScrollView>
  );
}

export function MessagesScreen() {
  const { t } = useLocale();
  const { accessToken } = useMobileAuth();
  const [conversations, setConversations] = useState<MobileConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MobileMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    if (!accessToken) return;
    try {
      const res = await fetchConversations(accessToken);
      setConversations(res.items);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("state.error"));
    }
  }, [accessToken, t]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const openThread = async (convId: string) => {
    if (!accessToken) return;
    setActiveId(convId);
    try {
      const res = await fetchConversationMessages(accessToken, convId);
      setMessages(res.items);
      await markConversationRead(accessToken, convId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load messages.");
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <MobileCard>
        <Text style={styles.heading}>Messages</Text>
        {!accessToken ? (
          <Text style={styles.body}>Sign in on the Profile tab to view private conversations.</Text>
        ) : (
          <>
            {error && <Text style={styles.errorText}>{error}</Text>}
            {conversations.length === 0 ? (
              <Text style={styles.muted}>{t("state.empty")}</Text>
            ) : (
              conversations.map((c) => (
                <View key={c.id} style={styles.itemBox}>
                  <Text style={styles.subheading}>
                    {c.other_participant_name} ({c.unread_count} unread)
                  </Text>
                  <View style={styles.mtSm}>
                    <MobileButton label="Open Thread" variant="secondary" onPress={() => void openThread(c.id)} />
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </MobileCard>

      {activeId && accessToken && (
        <MobileCard>
          <Text style={styles.subheading}>Conversation Thread</Text>
          {messages.map((m) => (
            <View key={m.id} style={styles.itemBox}>
              <Text style={styles.body}>{m.body}</Text>
            </View>
          ))}
          <TextInput
            style={styles.input}
            placeholder="Write a message..."
            value={draft}
            onChangeText={setDraft}
          />
          <MobileButton
            label="Send Message"
            disabled={!draft.trim()}
            onPress={() => {
              void sendConversationMessage(accessToken, activeId, draft.trim())
                .then(() => {
                  setDraft("");
                  return openThread(activeId);
                })
                .catch((err: unknown) => setError(err instanceof Error ? err.message : "Send failed."));
            }}
          />
        </MobileCard>
      )}
    </ScrollView>
  );
}

export function ProfileScreen() {
  const { locale, setLocale, t } = useLocale();
  const { accessToken, profile, loading, setSession, refreshProfile, signOut } = useMobileAuth();
  const [campuses, setCampuses] = useState<MobileCampus[]>([]);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [editName, setEditName] = useState("");
  const [emailToken, setEmailToken] = useState("");
  const [instId, setInstId] = useState("");
  const [faculty, setFaculty] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCampuses().then(setCampuses).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (profile) setEditName(profile.full_name);
  }, [profile]);

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {loading && <MobileLoadingState message={t("state.loading")} />}

      {!accessToken || !profile ? (
        <MobileCard>
          <Text style={styles.heading}>{mode === "login" ? t("action.login") : t("action.register")}</Text>
          <View style={styles.localeRow}>
            <View style={{ flex: 1 }}>
              <MobileButton
                label="Sign In"
                variant={mode === "login" ? "primary" : "secondary"}
                onPress={() => setMode("login")}
              />
            </View>
            <View style={{ flex: 1 }}>
              <MobileButton
                label="Register"
                variant={mode === "register" ? "primary" : "secondary"}
                onPress={() => setMode("register")}
              />
            </View>
          </View>
          {mode === "register" && (
            <TextInput style={styles.input} placeholder="Full Name" value={fullName} onChangeText={setFullName} />
          )}
          <TextInput
            style={styles.input}
            placeholder="Email"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            style={styles.input}
            placeholder="Password"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
          {error && <Text style={styles.errorText}>{error}</Text>}
          <View style={styles.mtSm}>
            <MobileButton
              label={mode === "login" ? t("action.login") : t("action.register")}
              onPress={() => {
                setError(null);
                if (mode === "login") {
                  void loginUser({ identifier_type: "email", identifier: email.trim(), password })
                    .then((res) => setSession(res))
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Login failed"));
                } else if (campuses.length > 0) {
                  void registerUser({
                    full_name: fullName.trim(),
                    account_type: "student",
                    campus_id: campuses[0].id,
                    email: email.trim(),
                    password,
                    preferred_language: locale,
                  })
                    .then((res) => setSession(res))
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Register failed"));
                }
              }}
            />
          </View>
        </MobileCard>
      ) : (
        <>
          <MobileCard>
            <MobileStatusBadge label={`${profile.role} • ${profile.eligibility_status}`} />
            <Text style={styles.heading}>{profile.full_name}</Text>
            <Text style={styles.body}>Account: {profile.account_status}</Text>
            <TextInput style={styles.input} value={editName} onChangeText={setEditName} placeholder="Full Name" />
            <View style={styles.localeRow}>
              <View style={{ flex: 1 }}>
                <MobileButton
                  label="Save Profile"
                  onPress={() => {
                    void updateMyProfile(accessToken, { full_name: editName.trim(), preferred_language: locale })
                      .then(() => refreshProfile())
                      .then(() => setMsg("Profile updated."))
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Update failed"));
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <MobileButton label="Sign Out" variant="secondary" onPress={() => void signOut()} />
              </View>
            </View>
            {msg && <Text style={styles.successText}>{msg}</Text>}
            {error && <Text style={styles.errorText}>{error}</Text>}
          </MobileCard>

          <MobileCard>
            <Text style={styles.subheading}>Email &amp; Institutional Verification</Text>
            <TextInput
              style={styles.input}
              placeholder="Email verification token"
              value={emailToken}
              onChangeText={setEmailToken}
            />
            <MobileButton
              label="Verify Email"
              variant="secondary"
              onPress={() => {
                void verifyEmailToken(emailToken.trim())
                  .then(() => setMsg("Email verified."))
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
              }}
            />
            <View style={styles.mtSm}>
              <MobileButton
                label="Resend Verification Email"
                variant="secondary"
                onPress={() => {
                  void resendEmailVerification(accessToken)
                    .then(() => setMsg("Verification email queued."))
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
                }}
              />
            </View>
            <TextInput
              style={styles.input}
              placeholder="Student / Staff ID"
              value={instId}
              onChangeText={setInstId}
            />
            <TextInput
              style={styles.input}
              placeholder="Faculty / Department"
              value={faculty}
              onChangeText={setFaculty}
            />
            <MobileButton
              label="Submit Institutional Verification"
              onPress={() => {
                void submitVerificationApplication(accessToken, {
                  submitted_data: { institutional_id: instId, faculty },
                  supporting_docs: [],
                })
                  .then(() => setMsg("Institutional verification submitted."))
                  .catch((err: unknown) => setError(err instanceof Error ? err.message : "Failed"));
              }}
            />
          </MobileCard>
        </>
      )}

      <MobileCard>
        <Text style={styles.subheading}>Language ({locale.toUpperCase()})</Text>
        <View style={styles.localeRow}>
          {SUPPORTED_LOCALES.map((loc) => (
            <View key={loc} style={{ flex: 1 }}>
              <MobileButton
                label={loc.toUpperCase()}
                variant={loc === locale ? "primary" : "secondary"}
                onPress={() => setLocale(loc)}
              />
            </View>
          ))}
        </View>
      </MobileCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface.soft },
  container: { padding: spacing.base },
  heroCard: {
    backgroundColor: colors.navy[900],
    borderRadius: radii.lg,
    padding: spacing.base,
    marginBottom: spacing.md,
  },
  heroBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(59, 130, 246, 0.25)",
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  heroBadgeText: { color: "#dbeafe", fontSize: 11, fontWeight: "700" },
  heroHeading: { fontSize: 22, fontWeight: "800", color: colors.text.inverse, marginTop: spacing.sm },
  heroBody: { fontSize: 13, color: "#bfdbfe", marginTop: spacing.xs },
  heading: { fontSize: 20, fontWeight: "700", color: colors.text.primary, marginTop: spacing.sm },
  subheading: { fontSize: 15, fontWeight: "600", color: colors.text.primary },
  body: { fontSize: 14, color: colors.text.muted, marginTop: spacing.xs },
  muted: { fontSize: 13, color: colors.text.muted, marginTop: spacing.sm },
  errorText: { fontSize: 13, color: "#b91c1c", marginTop: spacing.sm, fontWeight: "600" },
  successText: { fontSize: 13, color: "#047857", marginTop: spacing.sm, fontWeight: "600" },
  localeRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.sm },
  itemBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  itemTitle: { fontSize: 14, fontWeight: "600", color: colors.text.primary },
  mtSm: { marginTop: spacing.sm },
  input: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border.strong,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface.white,
    fontSize: 14,
  },
});
