import * as React from "react"
import { addPropertyControls, ControlType } from "framer"

const API_BASE_URL = "https://syncsphere-hiv6.onrender.com"

type CountryCode = "IN" | "US"
type RequestStatus = "loading" | "success" | "error"
type SortOption = "recommended" | "price-low" | "price-high"

interface Course {
    courseName: string
    courseCode: string
    description: string
    mainCategory: string
    shortCourse: string
    courseType: string
    pricePaise: number
    priceUsdCents: number
    mangoId: string
    refundable: boolean
}

interface CoursesSectionProps {
    sectionHeading: string
    accentColor: string
}

function isCourse(value: unknown): value is Course {
    if (!value || typeof value !== "object") return false

    const course = value as Partial<Course>
    return (
        typeof course.courseName === "string" &&
        typeof course.description === "string" &&
        typeof course.mainCategory === "string" &&
        typeof course.pricePaise === "number" &&
        typeof course.priceUsdCents === "number"
    )
}

function formatPrice(course: Course, countryCode: CountryCode): string {
    const amountInMinorUnits =
        countryCode === "IN" ? course.pricePaise : course.priceUsdCents

    if (!Number.isFinite(amountInMinorUnits)) return "Price unavailable"

    return new Intl.NumberFormat(countryCode === "IN" ? "en-IN" : "en-US", {
        style: "currency",
        currency: countryCode === "IN" ? "INR" : "USD",
    }).format(amountInMinorUnits / 100)
}

function CourseSkeleton() {
    return (
        <article className="sp-card sp-skeleton-card" aria-hidden="true">
            <div className="sp-skeleton sp-skeleton-chip" />
            <div className="sp-skeleton sp-skeleton-title" />
            <div className="sp-skeleton sp-skeleton-line" />
            <div className="sp-skeleton sp-skeleton-line sp-skeleton-line-short" />
            <div className="sp-skeleton sp-skeleton-price" />
        </article>
    )
}

function CourseCard({
    course,
    countryCode,
    countryStatus,
}: {
    course: Course
    countryCode: CountryCode | null
    countryStatus: RequestStatus
}) {
    return (
        <article className="sp-card">
            <div className="sp-card-topline">
                <span className="sp-category">{course.mainCategory}</span>
                {course.refundable === true && (
                    <span className="sp-refundable">Refundable</span>
                )}
            </div>

            <h3 className="sp-course-name">{course.courseName}</h3>
            <p className="sp-description">{course.description}</p>

            <div className="sp-price" aria-live="polite">
                {countryStatus === "loading" ? (
                    <span
                        className="sp-skeleton sp-skeleton-price-inline"
                        aria-label="Loading price"
                    />
                ) : countryStatus === "success" && countryCode ? (
                    formatPrice(course, countryCode)
                ) : (
                    <span className="sp-price-unavailable">
                        Price unavailable
                    </span>
                )}
            </div>
        </article>
    )
}

/**
 * @framerSupportedLayoutWidth any
 * @framerSupportedLayoutHeight auto
 */
export default function CoursesSection({
    sectionHeading = "Explore our courses",
    accentColor = "#6D5EF7",
}: CoursesSectionProps) {
    const [courses, setCourses] = React.useState<Course[]>([])
    const [coursesStatus, setCoursesStatus] =
        React.useState<RequestStatus>("loading")
    const [countryCode, setCountryCode] = React.useState<CountryCode | null>(
        null
    )
    const [countryStatus, setCountryStatus] =
        React.useState<RequestStatus>("loading")
    const [searchTerm, setSearchTerm] = React.useState("")
    const [sortOption, setSortOption] =
        React.useState<SortOption>("recommended")

    // Request counters prevent an older, slower response from replacing a newer retry.
    const coursesRequest = React.useRef(0)
    const countryRequest = React.useRef(0)

    const loadCourses = React.useCallback(async () => {
        const requestId = ++coursesRequest.current
        setCoursesStatus("loading")

        try {
            const response = await fetch(
                `${API_BASE_URL}/assignment/course-data`,
                {
                    method: "GET",
                    headers: { Accept: "application/json" },
                    cache: "no-store",
                }
            )

            if (!response.ok) {
                throw new Error(`Course request failed with ${response.status}`)
            }

            const data: unknown = await response.json()
            if (!Array.isArray(data) || !data.every(isCourse)) {
                throw new Error("Course response had an unexpected format")
            }

            if (requestId === coursesRequest.current) {
                setCourses(data)
                setCoursesStatus("success")
            }
        } catch (error) {
            if (requestId === coursesRequest.current) {
                console.error("Unable to load courses", error)
                setCoursesStatus("error")
            }
        }
    }, [])

    const loadCountry = React.useCallback(async () => {
        const requestId = ++countryRequest.current
        setCountryStatus("loading")

        try {
            const response = await fetch(
                `${API_BASE_URL}/assignment/country-code`,
                {
                    method: "GET",
                    headers: { Accept: "application/json" },
                    cache: "no-store",
                }
            )

            if (!response.ok) {
                throw new Error(
                    `Country request failed with ${response.status}`
                )
            }

            const data: unknown = await response.json()
            const code =
                data && typeof data === "object"
                    ? (data as { country_code?: unknown }).country_code
                    : null

            if (code !== "IN" && code !== "US") {
                throw new Error("Country response had an unexpected format")
            }

            if (requestId === countryRequest.current) {
                setCountryCode(code)
                setCountryStatus("success")
            }
        } catch (error) {
            if (requestId === countryRequest.current) {
                console.error("Unable to detect country", error)
                setCountryCode(null)
                setCountryStatus("error")
            }
        }
    }, [])

    React.useEffect(() => {
        loadCourses()
        loadCountry()

        return () => {
            coursesRequest.current += 1
            countryRequest.current += 1
        }
    }, [loadCourses, loadCountry])

    const visibleCourses = React.useMemo(() => {
        const query = searchTerm.trim().toLocaleLowerCase()
        const filtered = query
            ? courses.filter((course) =>
                  `${course.courseName} ${course.mainCategory} ${course.description}`
                      .toLocaleLowerCase()
                      .includes(query)
              )
            : courses

        if (sortOption === "recommended" || !countryCode) return filtered

        const priceKey = countryCode === "IN" ? "pricePaise" : "priceUsdCents"
        const direction = sortOption === "price-low" ? 1 : -1

        return [...filtered].sort((first, second) => {
            const priceDifference =
                (first[priceKey] - second[priceKey]) * direction
            return (
                priceDifference ||
                first.courseName.localeCompare(second.courseName)
            )
        })
    }, [courses, countryCode, searchTerm, sortOption])

    const retryFailedRequests = () => {
        if (coursesStatus === "error") loadCourses()
        if (countryStatus === "error") loadCountry()
    }

    const accentStyles = { "--sp-accent": accentColor } as React.CSSProperties

    return (
        <section
            className="sp-section"
            style={accentStyles}
            aria-labelledby="sp-heading"
        >
            <style>{styles}</style>

            <div className="sp-heading-row">
                <div>
                    <h2 id="sp-heading" className="sp-heading">
                        {sectionHeading}
                    </h2>
                </div>
            </div>

            {coursesStatus === "success" && courses.length > 0 && (
                <div className="sp-toolbar">
                    <label className="sp-search-wrap">
                        <span className="sp-visually-hidden">
                            Search courses
                        </span>
                        <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            className="sp-search-icon"
                        >
                            <path d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" />
                        </svg>
                        <input
                            className="sp-input"
                            type="search"
                            value={searchTerm}
                            onChange={(event) =>
                                setSearchTerm(event.target.value)
                            }
                            placeholder="Search courses"
                        />
                    </label>

                    <label className="sp-sort-wrap">
                        <span className="sp-visually-hidden">Sort courses</span>
                        <select
                            className="sp-select"
                            value={sortOption}
                            onChange={(event) =>
                                setSortOption(event.target.value as SortOption)
                            }
                            disabled={countryStatus !== "success"}
                            title={
                                countryStatus === "success"
                                    ? "Sort courses"
                                    : "Price sorting is available when regional pricing loads"
                            }
                        >
                            <option value="recommended">Recommended</option>
                            <option value="price-low">
                                Price: low to high
                            </option>
                            <option value="price-high">
                                Price: high to low
                            </option>
                        </select>
                    </label>
                </div>
            )}

            {countryStatus === "error" &&
                coursesStatus === "success" &&
                courses.length > 0 && (
                    <div className="sp-notice" role="status">
                        <span>
                            Regional pricing is temporarily unavailable.
                        </span>
                        <button
                            className="sp-text-button"
                            onClick={loadCountry}
                        >
                            Retry pricing
                        </button>
                    </div>
                )}

            {coursesStatus === "loading" && (
                <div
                    className="sp-grid"
                    aria-busy="true"
                    aria-label="Loading courses"
                >
                    {Array.from({ length: 6 }, (_, index) => (
                        <CourseSkeleton key={index} />
                    ))}
                </div>
            )}

            {coursesStatus === "error" && (
                <div className="sp-state" role="alert">
                    <div className="sp-state-icon">!</div>
                    <h3>We couldn’t load the courses</h3>
                    <p>Check your connection and try again.</p>
                    <button
                        className="sp-primary-button"
                        onClick={retryFailedRequests}
                    >
                        Retry
                    </button>
                </div>
            )}

            {coursesStatus === "success" && courses.length === 0 && (
                <div className="sp-state">
                    <div className="sp-state-icon">0</div>
                    <h3>No courses are available right now</h3>
                    <p>Please check back soon.</p>
                </div>
            )}

            {coursesStatus === "success" &&
                courses.length > 0 &&
                visibleCourses.length === 0 && (
                    <div className="sp-state">
                        <div className="sp-state-icon">?</div>
                        <h3>No courses match your search</h3>
                        <p>Try another term or clear your search.</p>
                        <button
                            className="sp-primary-button"
                            onClick={() => setSearchTerm("")}
                        >
                            Clear search
                        </button>
                    </div>
                )}

            {coursesStatus === "success" && visibleCourses.length > 0 && (
                <div className="sp-grid">
                    {visibleCourses.map((course, index) => (
                        <CourseCard
                            key={course.mangoId || course.courseCode || index}
                            course={course}
                            countryCode={countryCode}
                            countryStatus={countryStatus}
                        />
                    ))}
                </div>
            )}
        </section>
    )
}

addPropertyControls(CoursesSection, {
    sectionHeading: {
        type: ControlType.String,
        title: "Heading",
        defaultValue: "Explore our courses",
    },
    accentColor: {
        type: ControlType.Color,
        title: "Brand Colour",
        defaultValue: "#6D5EF7",
    },
})

const styles = `
.sp-section {
    --sp-accent: #6D5EF7;
    box-sizing: border-box;
    width: 100%;
    container-type: inline-size;
    padding: 72px clamp(20px, 5vw, 64px);
    color: #17162B;
    background: #F7F7FB;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.sp-section *, .sp-section *::before, .sp-section *::after { box-sizing: border-box; }

.sp-heading-row {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 24px;
    max-width: 1120px;
    margin: 0 auto 28px;
}

.sp-heading {
    margin: 0;
    max-width: 720px;
    font-size: clamp(34px, 5cqw, 54px);
    line-height: 1.04;
    letter-spacing: -0.045em;
}

.sp-toolbar {
    display: flex;
    gap: 12px;
    max-width: 1120px;
    margin: 0 auto 24px;
}

.sp-search-wrap { position: relative; flex: 1 1 360px; }
.sp-sort-wrap { flex: 0 1 210px; }
.sp-search-icon {
    position: absolute;
    top: 50%;
    left: 16px;
    width: 19px;
    height: 19px;
    fill: none;
    stroke: #777587;
    stroke-linecap: round;
    stroke-width: 1.8;
    transform: translateY(-50%);
    pointer-events: none;
}

.sp-input, .sp-select {
    width: 100%;
    min-height: 48px;
    border: 1px solid #DDDCE6;
    border-radius: 12px;
    outline: none;
    color: #17162B;
    background: #FFFFFF;
    font: inherit;
    font-size: 15px;
    transition: border-color 160ms ease, box-shadow 160ms ease;
}

.sp-input { padding: 0 16px 0 46px; }
.sp-select { padding: 0 38px 0 14px; cursor: pointer; }
.sp-select:disabled { color: #9997A6; cursor: not-allowed; background: #F0EFF4; }
.sp-input:focus, .sp-select:focus {
    border-color: var(--sp-accent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--sp-accent) 18%, transparent);
}

.sp-notice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    max-width: 1120px;
    margin: 0 auto 20px;
    padding: 12px 14px;
    border: 1px solid #E6D9A7;
    border-radius: 12px;
    color: #66551A;
    background: #FFF9E5;
    font-size: 14px;
}

.sp-text-button {
    border: 0;
    padding: 3px;
    color: inherit;
    background: transparent;
    font: inherit;
    font-weight: 750;
    text-decoration: underline;
    cursor: pointer;
}

.sp-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 20px;
    max-width: 1120px;
    margin: 0 auto;
}

.sp-card {
    display: flex;
    min-width: 0;
    min-height: 285px;
    flex-direction: column;
    padding: 24px;
    overflow: hidden;
    border: 1px solid #E6E5ED;
    border-radius: 18px;
    background: #FFFFFF;
    box-shadow: 0 10px 30px rgba(31, 27, 68, 0.055);
}

.sp-card-topline { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.sp-category {
    overflow: hidden;
    color: var(--sp-accent);
    font-size: 12px;
    font-weight: 800;
    letter-spacing: 0.075em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
}

.sp-refundable {
    flex: 0 0 auto;
    padding: 5px 8px;
    border-radius: 999px;
    color: #176C4B;
    background: #E9F8F0;
    font-size: 11px;
    font-weight: 750;
}

.sp-course-name {
    margin: 22px 0 10px;
    overflow-wrap: anywhere;
    font-size: 23px;
    line-height: 1.16;
    letter-spacing: -0.025em;
}

.sp-description {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    color: #676575;
    font-size: 15px;
    line-height: 1.55;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
}

.sp-price {
    min-height: 31px;
    margin-top: auto;
    padding-top: 28px;
    font-size: 23px;
    font-weight: 800;
    letter-spacing: -0.025em;
}

.sp-price-unavailable { color: #7C7988; font-size: 14px; font-weight: 650; letter-spacing: 0; }
.sp-state {
    max-width: 1120px;
    margin: 0 auto;
    padding: 64px 24px;
    border: 1px dashed #D4D2DE;
    border-radius: 18px;
    text-align: center;
    background: #FFFFFF;
}
.sp-state-icon {
    display: grid;
    width: 42px;
    height: 42px;
    margin: 0 auto 16px;
    place-items: center;
    border-radius: 50%;
    color: var(--sp-accent);
    background: color-mix(in srgb, var(--sp-accent) 12%, white);
    font-weight: 850;
}
.sp-state h3 { margin: 0 0 8px; font-size: 21px; }
.sp-state p { margin: 0; color: #6D6B7D; }
.sp-primary-button {
    min-height: 44px;
    margin-top: 22px;
    border: 0;
    border-radius: 10px;
    padding: 0 20px;
    color: #FFFFFF;
    background: var(--sp-accent);
    font: inherit;
    font-weight: 750;
    cursor: pointer;
}

.sp-skeleton {
    border-radius: 8px;
    background: linear-gradient(100deg, #ECEBF1 30%, #F7F6F9 50%, #ECEBF1 70%);
    background-size: 250% 100%;
    animation: sp-shimmer 1.35s ease-in-out infinite;
}
.sp-skeleton-chip { width: 38%; height: 14px; }
.sp-skeleton-title { width: 72%; height: 28px; margin-top: 27px; }
.sp-skeleton-line { width: 100%; height: 14px; margin-top: 18px; }
.sp-skeleton-line-short { width: 78%; margin-top: 9px; }
.sp-skeleton-price { width: 34%; height: 25px; margin-top: auto; }
.sp-skeleton-price-inline { display: inline-block; width: 96px; height: 25px; }
.sp-visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
}

@keyframes sp-shimmer { to { background-position-x: -250%; } }

@container (max-width: 900px) {
    .sp-section { padding: 58px 32px; }
    .sp-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sp-heading { font-size: clamp(34px, 7cqw, 48px); }
}

@container (max-width: 580px) {
    .sp-section { padding: 46px 20px; }
    .sp-heading-row { display: block; margin-bottom: 22px; }
    .sp-heading { font-size: 36px; }
    .sp-toolbar { flex-direction: column; }
    .sp-search-wrap, .sp-sort-wrap { flex-basis: auto; width: 100%; }
    .sp-notice { align-items: flex-start; flex-direction: column; }
    .sp-grid { grid-template-columns: minmax(0, 1fr); gap: 16px; }
    .sp-card { min-height: 260px; padding: 21px; }
}

@media (prefers-reduced-motion: reduce) {
    .sp-skeleton { animation: none; }
}
`
