// Turns a loan event into a message for one person. The event carries only
// the recipient's first name and address, the tool name and the dates.
const { event } = $input.first().json;
const { eventId, type, tool, loan, recipient, link } = event;
const dates = loan.startDate === loan.endDate ? loan.startDate : `${loan.startDate} to ${loan.endDate}`;

const templates = {
  "loan.requested": [
    `New request for your ${tool.name}`,
    `A neighbor would like to borrow your ${tool.name} (${dates}).`,
  ],
  "loan.approved": [`Approved: ${tool.name}`, `Your request to borrow the ${tool.name} (${dates}) was approved.`],
  "loan.declined": [`Not this time: ${tool.name}`, `Your request to borrow the ${tool.name} (${dates}) was declined.`],
  "loan.cancelled":
    recipient.role === "lender"
      ? [`Request withdrawn: ${tool.name}`, `A request to borrow your ${tool.name} (${dates}) was withdrawn.`]
      : [
          `Booking cancelled: ${tool.name}`,
          `The ${tool.name} is no longer listed, so your booking (${dates}) was cancelled.`,
        ],
  "loan.returned": [`Returned: ${tool.name}`, `The owner marked the ${tool.name} as returned. Thanks for borrowing.`],
};

const template = templates[type];
if (!template) throw new Error(`Unknown loan event type: ${type}`);
const [subject, sentence] = template;

return [
  {
    json: {
      eventId,
      to: recipient.email,
      subject: `LendLoop: ${subject}`,
      text: `Hi ${recipient.firstName},\n\n${sentence}\nOpen LendLoop: ${link}`,
    },
  },
];
