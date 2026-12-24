import { Card, Empty, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Card>
      <Empty
        icon="search"
        title="We could not find that"
        action={<LinkButton href="/">Go to your home page</LinkButton>}
      >
        It may not exist, or your account may not have access to it.
      </Empty>
    </Card>
  );
}
