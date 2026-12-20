import { GithubLogoIcon } from "@phosphor-icons/react/dist/ssr"
import { GradientButton } from "@/components/ui/gradient-button"

export async function HeroSection() {
  return (
    <div className="flex justify-center text-base-content gap-10 px-10 min-[1250px]:gap-40 relative my-30 max-lg:mb-15">
      <div className="my-auto">
        <p className="font-serif text-center text-5xl max-md:leading-14 md:text-7xl">
          Ready to use <br /> lively backgrounds
        </p>

        <p className="font-sans mt-5 text-md sm:text-lg text-center mx-auto text-base-content/70 max-w-130">
          Independent components made using Tailwind and JSX that can easily integrate with your React JS and Next JS app.
        </p>

        <div className="w-full mt-5 flex justify-center select-none">
          <GradientButton
            className="font-sans font-semibold"
            href="https://github.com/Netmods/Drapes-ui"
            target="_blank"
            rel="noopener noreferrer"
            data-snow-surface="6"
          >
            <GithubLogoIcon size={20} weight="bold" />
            Contribute Here
          </GradientButton>
        </div>
      </div>
    </div>
  )
}
