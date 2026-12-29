import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Activity,
  Brain,
  Bell,
  CalendarDays,
  ChevronRight,
  HardDrive,
  KeyRound,
  LockKeyhole,
  Mic,
  Palette,
  Search,
  Shield,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  loadProfile,
  uploadAvatar,
  useProfile,
} from "@/lib/nova-profile";
import { getLocalUser } from "@/lib/nova-auth";
import { HumanInteractionPanel } from "@/components/nova/HumanInteractionPanel";

const categories = [
  {
    name: "Personality & Behaviour",
    icon: Brain,
    description: "NOVA conversation style and adaptive interaction",
  },
  {
    name: "Account",
    icon: UserRound,
    description: "Identity and account access",
  },
  {
    name: "Voice & Audio",
    icon: Mic,
    description: "Voice interface and trusted speakers",
  },
  {
    name: "Memory",
    icon: HardDrive,
    description: "What NOVA remembers",
  },
  {
    name: "Privacy",
    icon: LockKeyhole,
    description: "Your data and boundaries",
  },
  {
    name: "Permissions",
    icon: KeyRound,
    description: "Resource access control",
  },
  {
    name: "Notifications",
    icon: Bell,
    description: "Received alerts and delivery",
  },
  {
    name: "Appearance",
    icon: Palette,
    description: "Interface and effects",
  },
  {
    name: "Automation",
    icon: CalendarDays,
    description: "Approved autonomous actions",
  },
  {
    name: "Audit & Activity",
    icon: Activity,
    description: "Review system events",
  },
];

const resources = [
  "Files",
  "Microphone",
  "Camera",
  "Calendar",
  "Contacts",
  "Notifications",
  "Devices",
  "Screen",
  "Applications",
];

const userStorageKey = (key: string) => `nova.account.${getLocalUser()?.id || "guest"}.${key}`;
const auditKey = () => userStorageKey("audit");

function audit(
  event: string,
  result = "Completed",
) {
  const next = [
    {
      time: new Date().toLocaleString(),
      event,
      result,
    },
    ...readAudit(),
  ];

  localStorage.setItem(
    auditKey(),
    JSON.stringify(next.slice(0, 100)),
  );
}

function readAudit(): {
  time: string;
  event: string;
  result: string;
}[] {
  try {
    return JSON.parse(
      localStorage.getItem(auditKey()) || "[]",
    );
  } catch {
    return [];
  }
}

export function SettingsCenter({
  onLockdown,
  onProfileChanged,
}: {
  onLockdown: () => void;
  onProfileChanged?: () => void;
}) {
  const [category, setCategory] = useState("Account");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState("");
  const [notice, setNotice] = useState("");

  const [values, setValues] = useState<
    Record<string, boolean>
  >(() => {
    try {
      return JSON.parse(
        localStorage.getItem(
          userStorageKey("settings.toggles"),
        ) || "{}",
      );
    } catch {
      return {};
    }
  });

  const [permissions, setPermissions] = useState<
    Record<string, string>
  >(() => {
    try {
      return JSON.parse(
        localStorage.getItem(userStorageKey("permissions")) ||
          "{}",
      );
    } catch {
      return {};
    }
  });

  const brief = (x: string) => {
    setNotice(x);

    window.setTimeout(() => setNotice(""), 2500);

    audit(x);
  };

  const toggle = (name: string) =>
    setValues((v) => {
      const n = {
        ...v,
        [name]: !(v[name] ?? true),
      };

      localStorage.setItem(
        userStorageKey("settings.toggles"),
        JSON.stringify(n),
      );

      audit(`${name} changed`);

      return n;
    });

  const results = useMemo(
    () =>
      search.trim()
        ? categories.filter(
            (c) =>
              c.name
                .toLowerCase()
                .includes(search.toLowerCase()) ||
              c.description
                .toLowerCase()
                .includes(search.toLowerCase()),
          )
        : [],
    [search],
  );

  return (
    <div className="settings-layout">
      <aside className="settings-rail">
        <div className="px-4 pt-5 pb-4">
          <p className="hud-label">
            CONFIGURATION / {categories.length} MODULES
          </p>

          <h2 className="mt-2 text-xl font-semibold">
            Settings Center
          </h2>
        </div>

        <nav aria-label="Settings categories">
          {categories.map(
            ({ name, icon: Icon }) => (
              <button
                key={name}
                className={`rail-item ${
                  category === name ? "selected" : ""
                }`}
                onClick={() => {
                  setCategory(name);
                  setDetail("");
                  setSearch("");
                }}
              >
                <Icon />
                <span>{name}</span>

                {category === name && (
                  <span className="rail-active-dot" />
                )}
              </button>
            ),
          )}
        </nav>

        <div className="rail-footer">
          <Shield size={16} />

          <span>
            System monitored
            <br />
            <small>
              Important issues appear in Notifications
            </small>
          </span>
        </div>
      </aside>

      <section className="settings-main">
        <div className="settings-top">
          <div>
            <p className="hud-label">
              NOVA OS / SETTINGS /{" "}
              {category.toUpperCase()}
            </p>

            <h1 className="mt-2 text-3xl font-semibold">
              {category}
            </h1>

            <p className="mt-1 text-sm text-muted-foreground">
              {
                categories.find(
                  (c) => c.name === category,
                )?.description
              }
            </p>
          </div>

          <div className="settings-search">
            <Search />

            <Input
              value={search}
              onChange={(e) =>
                setSearch(e.target.value)
              }
              placeholder="Search settings..."
            />
          </div>
        </div>

        <div className="mobile-category">
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value)
            }
          >
            {categories.map((c) => (
              <option key={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {search ? (
          <div className="settings-group">
            <p className="hud-label mb-4">
              SEARCH RESULTS · {results.length}
            </p>

            {results.map((r) => (
              <button
                className="search-result"
                key={r.name}
                onClick={() => {
                  setCategory(r.name);
                  setSearch("");
                }}
              >
                <span>{r.name}</span>
                <small>{r.description}</small>
                <ChevronRight />
              </button>
            ))}
          </div>
        ) : (
          <>
            {category === "Account" && (
              <AccountPanel
                onSaved={() => {
                  brief("Profile changes saved.");
                  onProfileChanged?.();
                }}
                onOpen={setDetail}
              />
            )}

            {category === "Personality & Behaviour" && (
              <HumanInteractionPanel onNotice={brief} />
            )}

            {category === "Voice & Audio" && (
              <VoicePanel onOpen={setDetail} />
            )}

            {category === "Memory" && (
              <div className="settings-group">
                <p className="hud-label mb-4">
                  PERSONAL MEMORY
                </p>

                <div className="stat-grid">
                  {[
                    ["Explicit", "USER CONTROLLED"],
                    ["Local", "CURRENT STORAGE"],
                    ["Provenance", "TRACKED"],
                    ["Review", "AVAILABLE"],
                  ].map(([n, t]) => (
                    <div key={t}>
                      <strong>{n}</strong>
                      <span>{t}</span>
                    </div>
                  ))}
                </div>

                <p className="mt-4 text-xs text-muted-foreground">
                  Personal memories are managed from the
                  Memory page. NOVA should only store what
                  the user explicitly authorizes.
                </p>
              </div>
            )}

            {category === "Privacy" && (
              <SettingsGroups
                groups={[
                  [
                    "DATA BOUNDARIES",
                    [
                      [
                        "Local-first data",
                        "Keep personal data on this device",
                        "toggle",
                      ],
                      [
                        "Telemetry",
                        "Allow diagnostic telemetry",
                        "toggle",
                      ],
                      [
                        "Private resources",
                        "Require authorization before access",
                        "toggle",
                      ],
                    ],
                  ],
                ]}
                values={values}
                toggle={toggle}
              />
            )}

            {category === "Permissions" && (
              <div className="settings-group">
                <p className="hud-label mb-4">
                  RESOURCE PERMISSIONS
                </p>

                {resources.map((r) => (
                  <div
                    className="setting-row"
                    key={r}
                  >
                    <div>
                      <b>{r}</b>
                      <p>
                        Resource-level permission
                      </p>
                    </div>

                    <select
                      value={
                        permissions[r] ||
                        "Ask every time"
                      }
                      onChange={(e) => {
                        const n = {
                          ...permissions,
                          [r]: e.target.value,
                        };

                        setPermissions(n);

                        localStorage.setItem(
                          userStorageKey("permissions"),
                          JSON.stringify(n),
                        );

                        audit(
                          `${r} permission changed`,
                        );
                      }}
                    >
                      <option>Allowed</option>
                      <option>Denied</option>
                      <option>
                        Ask every time
                      </option>
                    </select>
                  </div>
                ))}
              </div>
            )}

            {category === "Notifications" && (
              <SettingsGroups
                groups={[
                  [
                    "RECEIVED NOTIFICATION CHANNELS",
                    [
                      [
                        "System alerts",
                        "Important system monitoring notifications",
                        "toggle",
                      ],
                      [
                        "Security alerts",
                        "Account and security events",
                        "toggle",
                      ],
                      [
                        "Task alerts",
                        "Task deadlines and changes",
                        "toggle",
                      ],
                      [
                        "Calendar alerts",
                        "Upcoming event changes",
                        "toggle",
                      ],
                      [
                        "Device alerts",
                        "Trust and connection changes",
                        "toggle",
                      ],
                    ],
                  ],
                  [
                    "DELIVERY",
                    [
                      [
                        "Notification sounds",
                        "Play a sound for received notifications",
                        "toggle",
                      ],
                      [
                        "Quiet hours",
                        "Silence non-critical notifications",
                        "toggle",
                      ],
                    ],
                  ],
                ]}
                values={values}
                toggle={toggle}
              />
            )}

            {category === "Appearance" && (
              <AppearancePanel
                values={values}
                toggle={toggle}
                onNotice={brief}
              />
            )}

            {category === "Automation" && (
              <SettingsGroups
                groups={[
                  [
                    "AUTONOMY",
                    [
                      [
                        "Approved actions",
                        "Allow only actions explicitly authorized",
                        "toggle",
                      ],
                      [
                        "Confirmation requirements",
                        "Ask before sensitive actions",
                        "toggle",
                      ],
                      [
                        "Scheduled work",
                        "Run approved schedules",
                        "toggle",
                      ],
                      [
                        "Proactive notifications",
                        "Surface useful prompts",
                        "toggle",
                      ],
                    ],
                  ],
                  [
                    "SAFETY",
                    [
                      [
                        "Risk threshold",
                        "Block high-risk actions",
                        "toggle",
                      ],
                      [
                        "Background activity",
                        "Allow approved background work",
                        "toggle",
                      ],
                    ],
                  ],
                ]}
                values={values}
                toggle={toggle}
              />
            )}

            {category === "Audit & Activity" && (
              <AuditPanel onOpen={setDetail} />
            )}
          </>
        )}
      </section>

      {notice && (
        <div className="toast-note" role="status">
          {notice}
        </div>
      )}

      {detail && (
        <div
          className="drawer-backdrop"
          onClick={() => setDetail("")}
        >
          <aside
            className="detail-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="hud-label">
                SETTINGS / {category.toUpperCase()}
              </p>

              <Button
                size="icon"
                variant="ghost"
                onClick={() => setDetail("")}
              >
                <X />
              </Button>
            </div>

            <div className="flow-icon mt-10">
              <SlidersHorizontal />
            </div>

            <h2 className="mt-5 text-2xl font-semibold">
              {detail}
            </h2>

            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              This control is isolated from the visual layer
              and recorded in the local audit history when
              changed.
            </p>

            <Button
              className="mt-8"
              onClick={() => {
                brief(`${detail} saved`);
                setDetail("");
              }}
            >
              Save changes
            </Button>
          </aside>
        </div>
      )}
    </div>
  );
}

function AccountPanel({
  onSaved,
  onOpen,
}: {
  onSaved: () => void;
  onOpen: (x: string) => void;
}) {
  const { profile, refresh } = useProfile();
  const user = getLocalUser();

  const [inputName, setInputName] = useState(
    user?.fullName || "",
  );

  const [username, setUsername] = useState(
    user?.username || "",
  );

  const [file, setFile] = useState<File | null>(
    null,
  );

  const [preview, setPreview] = useState(
    profile?.avatarUrl || "",
  );

  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (profile?.avatarUrl) {
      setPreview(profile.avatarUrl);
    }
  }, [profile?.avatarUrl]);

  const choose = (f: File) => {
    if (!f.type.startsWith("image/")) return;

    setFile(f);

    const r = new FileReader();

    r.onload = () =>
      setPreview(String(r.result));

    r.readAsDataURL(f);
  };

  const save = async () => {
    const raw = localStorage.getItem(
      "nova.localUser",
    );

    if (raw) {
      const u = JSON.parse(raw);

      u.fullName = inputName.trim();
      u.username = username.trim().toLowerCase();

      localStorage.setItem(
        "nova.localUser",
        JSON.stringify(u),
      );
    }

    if (file) {
      await uploadAvatar(file);
    }

    await refresh();

    onSaved();
  };

  return (
    <div className="settings-group">
      <p className="hud-label mb-4">
        PROFILE / ACCOUNT
      </p>

      <div className="profile-edit">
        <button
          className="profile-avatar profile-avatar-xl"
          onClick={() => input.current?.click()}
        >
          {preview ? (
            <img src={preview} alt="Profile" />
          ) : (
            <UserRound />
          )}
        </button>

        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) =>
            e.target.files?.[0] &&
            choose(e.target.files[0])
          }
        />

        <div>
          <b>Profile picture</b>

          <p>
            Choose a new image. The selected photo is
            saved locally for this account.
          </p>

          <Button
            size="sm"
            variant="outline"
            onClick={() => input.current?.click()}
          >
            Change profile picture
          </Button>
        </div>
      </div>

      <div className="setting-row">
        <div>
          <b>Display name</b>
          <p>Name NOVA uses when addressing you</p>
        </div>

        <Input
          value={inputName}
          onChange={(e) =>
            setInputName(e.target.value)
          }
          className="w-48"
        />
      </div>

      <div className="setting-row">
        <div>
          <b>Username</b>
          <p>Account handle</p>
        </div>

        <Input
          value={username}
          onChange={(e) =>
            setUsername(e.target.value)
          }
          className="w-48"
        />
      </div>

      <div className="setting-row">
        <div>
          <b>Email</b>
          <p>Account contact</p>
        </div>

        <span className="text-xs text-muted-foreground">
          {user?.email}
        </span>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => onOpen("Account access")}
        >
          Account access
        </Button>

        <Button onClick={save}>
          Save changes
        </Button>
      </div>
    </div>
  );
}

function VoicePanel({
  onOpen,
}: {
  onOpen: (x: string) => void;
}) {
  return (
    <div className="settings-group">
      <div className="mb-5 rounded-lg border border-primary/20 bg-primary/5 p-4">
        <p className="hud-label">AUTOMATIC NOVA VOICE</p>
        <p className="mt-2 text-sm leading-6">NOVA detects the spoken language from the audio segment after you press the microphone. It uses a male neural voice automatically: Prabhat for English, Madhur for Hindi, and Niranjan for Gujarati. Voice input is sent to Gemini for transcription; reply text is sent to Microsoft's Edge TTS service for audio. Internet is required; audio is not saved by this feature.</p>
      </div>
      <p className="hud-label mb-4">
        TRUSTED SPEAKER RECOGNITION
      </p>

      {[
        "Parth · Trusted",
        "Jiya · Trusted",
        "Unknown speaker · Restricted",
      ].map((x) => (
        <div
          className="setting-row"
          key={x}
        >
          <div>
            <b>{x}</b>
            <p>
              Explicit enrollment required · identity
              signal only
            </p>
          </div>

          <Button
            size="icon"
            variant="ghost"
            onClick={() => onOpen(x)}
          >
            <ChevronRight />
          </Button>
        </div>
      ))}

      <Button
        className="mt-4"
        onClick={() =>
          onOpen("Enroll trusted speaker")
        }
      >
        <Mic /> Enroll speaker
      </Button>
    </div>
  );
}

function SettingsGroups({
  groups,
  values,
  toggle,
}: {
  groups: [
    string,
    [string, string, string][],
  ][];
  values: Record<string, boolean>;
  toggle: (x: string) => void;
}) {
  return (
    <>
      {groups.map(([group, items]) => (
        <div
          className="settings-group"
          key={group}
        >
          <p className="hud-label mb-4">
            {group}
          </p>

          {items.map(
            ([name, desc, type]) => (
              <div
                className="setting-row"
                key={name}
              >
                <div>
                  <b>{name}</b>
                  <p>{desc}</p>
                </div>

                {type === "toggle" && (
                  <button
                    role="switch"
                    aria-checked={
                      values[name] ?? true
                    }
                    className={`nova-switch ${
                      (values[name] ?? true)
                        ? "is-on"
                        : ""
                    }`}
                    onClick={() =>
                      toggle(name)
                    }
                  >
                    <i />
                  </button>
                )}
              </div>
            ),
          )}
        </div>
      ))}
    </>
  );
}

function AppearancePanel({
  values,
  toggle,
  onNotice,
}: {
  values: Record<string, boolean>;
  toggle: (x: string) => void;
  onNotice: (x: string) => void;
}) {
  const [theme, setTheme] = useState(
    () =>
      localStorage.getItem(userStorageKey("theme")) ||
      "NOVA Dark",
  );

  const [density, setDensity] = useState(
    () =>
      localStorage.getItem(userStorageKey("density")) ||
      "Balanced",
  );

  const [accent, setAccent] = useState(
    () =>
      Number(
        localStorage.getItem(userStorageKey("accent")) ||
          "70",
      ),
  );

  useEffect(() => {
    // FIX: DOMStringMap uses an index signature under
    // noPropertyAccessFromIndexSignature.
    document.documentElement.dataset[
      "novaTheme"
    ] = theme;

    document.documentElement.style.setProperty(
      "--nova-accent-intensity",
      String(accent / 100),
    );

    localStorage.setItem(
      userStorageKey("theme"),
      theme,
    );

    localStorage.setItem(
      userStorageKey("density"),
      density,
    );

    localStorage.setItem(
      userStorageKey("accent"),
      String(accent),
    );
  }, [theme, density, accent]);

  return (
    <>
      <div className="settings-group">
        <p className="hud-label mb-4">
          DISPLAY MODES
        </p>

        <div className="setting-row">
          <div>
            <b>Theme</b>
            <p>Choose the interface theme</p>
          </div>

          <select
            value={theme}
            onChange={(e) =>
              setTheme(e.target.value)
            }
          >
            <option>NOVA Dark</option>
            <option>Midnight</option>
            <option>High Contrast</option>
          </select>
        </div>

        <div className="setting-row">
          <div>
            <b>HUD density</b>
            <p>
              Choose how much data is visible
            </p>
          </div>

          <select
            value={density}
            onChange={(e) =>
              setDensity(e.target.value)
            }
          >
            <option>Minimal</option>
            <option>Balanced</option>
            <option>Immersive</option>
          </select>
        </div>

        <div className="setting-row">
          <div>
            <b>Compact mode</b>
            <p>Tighter interface spacing</p>
          </div>

          <button
            className={`nova-switch ${
              (values["Compact mode"] ?? false)
                ? "is-on"
                : ""
            }`}
            onClick={() =>
              toggle("Compact mode")
            }
          >
            <i />
          </button>
        </div>

        <div className="setting-row">
          <div>
            <b>Accessibility mode</b>
            <p>
              Increase clarity and contrast
            </p>
          </div>

          <button
            className={`nova-switch ${
              (values["Accessibility mode"] ??
              false)
                ? "is-on"
                : ""
            }`}
            onClick={() =>
              toggle("Accessibility mode")
            }
          >
            <i />
          </button>
        </div>
      </div>

      <div className="settings-group">
        <p className="hud-label mb-4">
          VISUAL EFFECTS
        </p>

        {[
          [
            "Accent intensity",
            accent,
            setAccent,
          ],
          [
            "Animation intensity",
            66,
            undefined,
          ],
          [
            "Glow intensity",
            70,
            undefined,
          ],
          [
            "Transparency",
            78,
            undefined,
          ],
        ].map(
          ([name, val, setter]: any) => (
            <div
              className="setting-row"
              key={name}
            >
              <div>
                <b>{name}</b>
                <p>
                  Interface visual intensity
                </p>
              </div>

              <input
                type="range"
                min="0"
                max="100"
                value={val}
                onChange={(e) =>
                  setter &&
                  setter(+e.target.value)
                }
              />
            </div>
          ),
        )}

        {[
          "Background effects",
          "Particles",
          "Grid",
        ].map((n) => (
          <div
            className="setting-row"
            key={n}
          >
            <div>
              <b>{n}</b>
              <p>
                Toggle this visual layer
              </p>
            </div>

            <button
              className={`nova-switch ${
                (values[n] ?? true)
                  ? "is-on"
                  : ""
              }`}
              onClick={() => toggle(n)}
            >
              <i />
            </button>
          </div>
        ))}

        <Button
          className="mt-4"
          onClick={() =>
            onNotice(
              "Appearance changes applied immediately.",
            )
          }
        >
          Apply appearance
        </Button>
      </div>
    </>
  );
}

function AuditPanel({
  onOpen,
}: {
  onOpen: (x: string) => void;
}) {
  const [events, setEvents] = useState(
    readAudit(),
  );

  useEffect(() => {
    const t = setInterval(
      () => setEvents(readAudit()),
      1000,
    );

    return () => clearInterval(t);
  }, []);

  return (
    <div className="settings-group">
      <div className="flex items-center justify-between gap-3 mb-5">
        <p className="hud-label">
          AUDIT & ACTIVITY
        </p>

        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            localStorage.setItem(
              auditKey(),
              "[]",
            );
            setEvents([]);
          }}
        >
          Clear local log
        </Button>
      </div>

      <div className="audit-table">
        <div className="audit-head">
          <span>TIME</span>
          <span>EVENT</span>
          <span>RESULT</span>
        </div>

        {events.map((e, i) => (
          <button
            className="audit-row audit-row-3"
            key={i}
            onClick={() =>
              onOpen(e.event)
            }
          >
            <span>{e.time}</span>
            <b>{e.event}</b>
            <span>{e.result}</span>
          </button>
        ))}

        {events.length === 0 && (
          <p className="p-5 text-sm text-muted-foreground">
            No audit events recorded yet.
          </p>
        )}
      </div>
    </div>
  );
}