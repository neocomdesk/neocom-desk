# Scope decisions — One word per page and game term in each language

_Recorded 2026-12-23._

- **A page has one name in each language,** the same in navigation, its title and the links that name it. A translation pass keeps the words below.

  | Language | Thing                | Word                             | Not                              |
  | -------- | -------------------- | -------------------------------- | -------------------------------- |
  | de       | Appraisal            | Schätzung                        | Appraisal                        |
  | de       | Hauling              | Transport                        | Hauling                          |
  | fr       | Assets, Corp Assets  | Possessions, Possessions de corp | Actifs, biens                    |
  | fr       | Route Safety         | Sécurité du trajet               | Sécurité de l'itinéraire         |
  | ja       | Assets               | アセット                         | 資産                             |
  | ja       | Contacts             | 連絡先                           | コンタクト                       |
  | ko       | Fleet                | 함대                             | 플릿                             |
  | ru       | Corp Assets          | Корпоративное имущество          | Активы корпорации                |
  | ru       | Employment history   | История корпораций               | Трудовая история, история службы |
  | zh       | Moon                 | 卫星                             | 月球                             |
  | zh       | Alert                | 警报                             | 提醒                             |
  | zh       | Reinforced structure | 增强                             | 增援                             |

- **Words that stay.** French asset safety keeps "actifs". Japanese net worth is 純資産. In Chinese, 提醒 is a reminder or the verb "warn", and 增援 is reinforcements arriving in a fight.
- **Chinese industry jobs are not settled.** 任务 is the usual word and also means an agent mission; a few strings say 作业. A native speaker picks one before either is renamed.
- **The French tab is short on purpose.** "Sécurité de l'itinéraire" is 24 characters; "Sécurité du trajet" is 18.
- **Empire names are translated in ru and zh,** with the words the Star Map uses.
- **A Russian `_one` form shows its count.** Russian uses it for 21, 31 and 101 too, so "delete this mail" would be wrong for 21 mails. `src/i18n/russianSingularCount.test.ts` allows a form without the count only when it is listed with its reason: the number is in another placeholder, the number is shown beside the unit, the words are true for any number, or the count never reaches 21.
- **That test skips every key section starting with `pi` until #7787 merges,** because that PR rewrites them. Remove the skip after it merges, and fix or list what the test then reports.
