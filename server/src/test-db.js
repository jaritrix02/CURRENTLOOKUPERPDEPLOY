const { prisma } = require('./db');

async function main() {
  const passes = await prisma.employeeGatePass.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    include: { employee: true }
  });
  console.log("Recent gate passes:");
  console.log(JSON.stringify(passes, null, 2));
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
