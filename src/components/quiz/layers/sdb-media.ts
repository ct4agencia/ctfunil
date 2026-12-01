// Versões recortadas e otimizadas dos ícones usados no SDB público.
const publishedIcons: Readonly<Record<string, string>> = {
  "ecrt5EpWVPk65L4VgdKcQhSkNgjJfX": "alarm-clock",
  "43VZhAcU7JKxhtAu9AMg31aBRMouZl": "basic-sewing-kit",
  "NPWlghgOkWsgF4xolYbb4TzXYD4tRh": "briefcase",
  "bphMs6CK6BRIQtOvTqwfMJX9QG4Alx": "broken-heart",
  "ij7GEZhfmzLNlLgDJVhkST8FIm5rJV": "calendar",
  "lJtgyMsZAMhsOQy6TgetNuRXs9wjhj": "compass",
  "HxkHOBcRu9zLG3Rw8SxhR3eCBLXnsH": "crafting-table",
  "9khJ7pM9UruzpEM1DbguP27iA9PT3d": "door",
  "R9cxrAN8twvfVP3uUpySKjisZXSq2d": "emoji-1f469-200d-1f467",
  "OwRsjQa93j0qrXycTH8xURAl26S4Wr": "emoji-1f6cd-fe0f",
  "vA06q2CBDuOqTcCWDFvDQ6VcW4cy1T": "emoji-274c",
  "YIIORz7AU3ty9ahceR5UNJmy6uZhX3": "empty-wallet",
  "Tu0liR9bpDlPqjqWsJOwGAB7UoCnPg": "eye",
  "VCxaluugoXxQ6G57uYpHSlGZL18bLp": "gift-box",
  "OAYK6HWr7j9IxNH5mk3vkntjQCJnwc": "handbag",
  "Gltr4d4OAbHC60gVRCgPY2CV0cgpMe": "hourglass-timer",
  "0OoMAJRtHLxXtHGKaC50y1kLqsAPFV": "house",
  "UsyTZyMk2er8VfZu1T68Z4BbnfHYL1": "laptop",
  "oKmcX6Scsb03ofRIcpVfqdCdpSBiC3": "money-bag",
  "ADgY0gaVMr8Bpae7FAkS6OYfrvwYUu": "needle",
  "w3bvfBD16c7MF1Zm0Gx7KAeMsTtF3T": "play-button",
  "GHLlVvoifSdvzv5ojMTLUf8GOVIeee": "question-mark",
  "S8fapvHHVMG8xHldh4MExJJeUU0IE1": "resume",
  "zinuK3KvXAD9qQdJU3X1L9CwMQUpgw": "rocking-chair",
  "SCayfJIe6Xu8iQD1VS4bE22Gj2uHTc": "sewing-machine",
  "hoysfVCXwcawKj1Kr7C6goZVRR1sP9": "shop",
  "bFQjhV0ScqwiaTwW66lJeRIULMAZhZ": "spool-of-thread",
  "f7rdIE4CfBPLp1ltnBHOmQV1WxtMms": "timer",
  "pDLFY2aJ6Wy7iz4f6hQ9Gz8XKDf4HP": "tote-bag",
  "BwtahaCLSoUOyWdITnlPCNiwzCLUdL": "trophy",
  "4nOJYyI1HbLAiWaGB8U340K3zNWcjK": "wall-clock",
  "lBs3zNIOTTmmrpigxzkX6lpaV1ytCO": "wire-mesh-panel",
  "TfAitrt3S2LDsJeuM7BOSHangtsqKC": "yarn"
};

export function sdbOptionImage(src: string) {
  const match = /^https:\/\/thiings-assets\.com\/i\/([a-z0-9]+)\/160\.avif$/i.exec(src);
  const icon = match && publishedIcons[match[1]];
  return icon ? `/sdb-claude/img/thiings/${icon}.webp` : src;
}
