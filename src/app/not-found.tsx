import { Alone } from "@/components/door";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Alone title="We could not find that" intro="It may not exist, or your account may not have access to it.">
      <LinkButton href="/">Go to your home page</LinkButton>
    </Alone>
  );
}
