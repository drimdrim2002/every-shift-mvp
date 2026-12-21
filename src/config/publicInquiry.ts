export interface PublicInquiryRuntimeEnv {
  VITE_PUBLIC_INQUIRY_FORM_URL?: string
  VITE_DEMO_CTA_URL?: string
}

export function getPublicInquiryFormUrl(
  env: PublicInquiryRuntimeEnv = import.meta.env,
) {
  return (env.VITE_PUBLIC_INQUIRY_FORM_URL ?? '').trim()
}

export function getDemoCtaUrl(
  env: PublicInquiryRuntimeEnv = import.meta.env,
) {
  const demoUrl = (env.VITE_DEMO_CTA_URL ?? '').trim()
  if (demoUrl) {
    return demoUrl
  }

  return getPublicInquiryFormUrl(env)
}
