# How to test Prudent Monitoring

This takes about ten minutes. Every business here is fictional.

## Sign in

Go to https://prudent-trade-monitoring.vercel.app. There is one sign-in page for everyone. The account decides which portal opens. The password comes with the submission, and it is the same for all six accounts.

| Portal            | Email                     | What it holds                               |
| ----------------- | ------------------------- | ------------------------------------------- |
| Prudent (admin)   | `desk@prudent.example`    | Everything                                  |
| Investor A        | `team@investor-a.example` | Alpha and Horizon, ₦130m outstanding        |
| Investor B        | `team@investor-b.example` | Meridian, ₦50m outstanding                  |
| Alpha Commodities | `office@alpha.example`    | Sesame, 80 of 100 tonnes counted            |
| Horizon Trading   | `office@horizon.example`  | Soybeans, with a draft report it cannot see |
| Meridian Minerals | `office@meridian.example` | Lithium ore, on track                       |

**Tip:** keep Prudent in a normal window and a client in a private window, so you can watch one change the other.

## The eight steps in the brief

Sign in as Prudent.

1. **Open a transaction.** Choose an investee and an investor. If a business is missing, add it without leaving the form.
2. **Set the goods, the money and the milestones.** The alert limits are on the third step.
3. **Write a report.** Enter a count below 90% of the volume. The panel on the right warns you about the alert before you publish. Attach a PDF or a photo.
4. **Save the draft, verify it, then publish it.** Look at the client's window before you publish: nothing has changed there yet.
5. **Reload the client's window.** The count, the picture and the report are there now.
6. **Look at Risks.** The shortfall alert raised itself.
7. **Recommend an action** on that alert. Both parties can read it.
8. **Record a repayment.** What is owed falls for Prudent, the investor and the investee.

**History**, on the transaction, lists all of it: who did what, and when.

## Sign up as a new business

A new business sees no records until Prudent has checked it. You can play both parts.

1. In a private window, choose "Create an account". Use an email address you can open.
2. Open the link in the confirmation email, then follow the steps. If the email is not there after a minute, check the spam folder.
3. The page then says that Prudent is checking your business. In the Prudent window, open **Home**. Next to the new business, choose **Check the business**.
4. Write how you checked it. A few words will do for a test. Choose **Confirm this business**.
5. Choose **Open a transaction**, and go back to the private window to see it arrive.

## Late money

As Prudent, open a transaction that ended yesterday, with its milestones on or before that day. An alert says how much is overdue as soon as the record opens, and the investor sees it on their home page. Record the repayment, and the alert closes itself.

## Try to break in

- As Investor B, open the address of an Alpha transaction, report or file. Each one says it could not be found.
- As Prudent, add Investor B to an Alpha transaction (Money, "Add an investor"), then recommend an action to Investor B. Investor A sees neither the new investor nor the advice.
- As an investee, look for a way to remove an investor. There is none, and the page says why.
- As Prudent, look for "End access" on a contract that is still owed money. It appears only once the contract is repaid.

## Prices

- **Prices** shows where each figure came from and how old it is. Soybeans and lithium come from live sources, and sesame is entered by hand.
- As Prudent, choose **Enter a price** and add a sesame price of ₦1,200 a kilogram, dated today, with the source "Nigerian exchange spot, Mansa Markets". Compared with the last price from that source, it is down more than 10%, so an alert raises itself.
