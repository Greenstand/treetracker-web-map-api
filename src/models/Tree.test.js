const Tree = require("./Tree");
const {Pool} = require("pg");
jest.mock("pg");

describe("Tree", () => {
  let query;

  beforeEach(() => {
    query = jest.fn().mockReturnValue(true);
    Pool.prototype.query = query;
  })

  it("getTree", async () => {
    query
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
        }],
      });
    const tree = new Tree();
    const treeDetail = await tree.getTreeById(1);
    expect(treeDetail).toEqual({id: 1});
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("getTreeByName", async () => {
    query
      .mockResolvedValueOnce({
        rows: [{
          id: 1,
        }],
      });
    const tree = new Tree();
    const treeDetail = await tree.getTreeByName("a_b_c");
    expect(treeDetail).toEqual({id: 1});
    expect(query).toHaveBeenCalledTimes(1);
  });

});
